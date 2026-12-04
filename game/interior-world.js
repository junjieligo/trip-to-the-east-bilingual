import * as THREE from "./vendor/three.module.js";
import { createAvatarModel, MAP_TRAVELLER_SCALE } from "./avatar.js?v=1.52";
import { createYuModel } from "./yu.js?v=1.16";
import { createIndoorHostSprite } from "./indoor-host-sprite.js?v=1.56";
import { indoorHostPortrait } from "./indoor-host-art.js?v=1.56";
import { ROOM_WELCOMES } from "./room-welcomes.js?v=1.56";
import { RESIDENTS, TRAIL_RESIDENTS } from "./neighbours-content.js?v=1.52";
import { createInteriorScene } from "./interior-scenes.js?v=1.54";
import { getInterior, INTERIOR_WALK_SPEED, canStandInside, moveInside,
  planInteriorRoute, advanceInteriorRoute } from "./interior-navigation.js?v=1.54";

/** Mount a freely walkable room. Entry never starts a lesson.
 * onLesson(placeId) requires an explicit action at the station. The caller may
 * dispose immediately, or pause while its lesson dialog covers this room.
 * spawnAt:'station' restores a traveller after a lesson, without auto-launch.
 */
export function mountInterior(host, {
  placeId = "hotpot", profile = {}, spawnAt = "entrance",
  onLesson = () => {}, onExit = () => {}, onReady = () => {}, onError = () => {}, onWelcome = () => {},
  isWelcomeSpeaking = () => false, translations = true,
} = {}) {
  const room = getInterior(placeId);
  const seats = room.seats || [];
  host.style.setProperty("--interior-background", room.background);
  const residentId = TRAIL_RESIDENTS[placeId] || TRAIL_RESIDENTS.hotpot;
  const residentDefinition = RESIDENTS[residentId];
  const welcome = ROOM_WELCOMES[placeId];
  const shell = document.createElement("section");
  shell.className = "interior-scene"; shell.tabIndex = -1;
  shell.setAttribute("aria-label", `${room.english}: walk around with arrow keys or tap the floor`);
  shell.innerHTML = `<canvas class="interior-canvas" tabindex="0" aria-label="Walkable 3D ${room.english}"></canvas>
    <div class="interior-hud"><header class="interior-header"><div><h1 lang="zh">${room.name}</h1><p>${room.english}</p></div>
      <button type="button" class="interior-leave" aria-label="Leave ${room.english}"><span aria-hidden="true">↗</span> Exit <span lang="zh">出口</span></button>
    </header>
    <div class="interior-host-welcome" role="status" aria-live="polite" hidden>
      ${indoorHostPortrait(residentId, placeId)}
      <div class="interior-dialogue-text"><span class="interior-speaker-name" lang="zh">${residentDefinition.zh}</span>
      <b lang="zh">${welcome.zh}</b>${translations ? `<small lang="en">${welcome.en}</small>` : ""}</div>
    </div>
    <button type="button" class="interior-station-pin"><span class="interior-pin-mark" aria-hidden="true">!</span><span>${room.stationName}</span></button>
    <button type="button" class="interior-exit-pin" aria-label="Walk to the exit">↗ <span lang="zh">出口</span></button>
    <div class="interior-bottom"><div class="interior-dpad" aria-label="Walking controls">
      <button type="button" data-walk="up" aria-label="Walk forward">↑</button><button type="button" data-walk="left" aria-label="Walk left">←</button>
      <button type="button" data-walk="down" aria-label="Walk backward">↓</button><button type="button" data-walk="right" aria-label="Walk right">→</button></div>
      <div class="interior-action"><p class="interior-status" aria-live="polite">${seats.length ? "Tap a cushion to sit." : "Tap the floor to explore."}</p>
        <button type="button" class="interior-start"><span class="interior-start-label">Walk to ${room.stationName.toLowerCase()}</span> <span aria-hidden="true">→</span></button>
        <p class="interior-key-help">Arrow keys / WASD · E to interact</p></div></div></div>`;
  host.replaceChildren(shell);
  const canvas = shell.querySelector("canvas"), status = shell.querySelector(".interior-status");
  const stationButton = shell.querySelector(".interior-start"), stationPin = shell.querySelector(".interior-station-pin");
  const stationLabel = stationButton.querySelector(".interior-start-label");
  const exitPin = shell.querySelector(".interior-exit-pin");
  const hostWelcome = shell.querySelector(".interior-host-welcome");
  let welcomeDismissed = false;
  let renderer, scene = null, destroyed = false, ready = false, paused = false, busy = false, raf = 0, walking = false, framesRendered = 0;
  const cleanups = [];
  const listen = (target, name, callback, options) => {
    target.addEventListener(name, callback, options); cleanups.push(() => target.removeEventListener(name, callback, options));
  };
  const keys = new Set(), touchKeys = new Map();
  let position = { ...(spawnAt === "station" ? room.station : room.entrance) }, route = [], routeIntent = null;
  let seated = null, sittingBlend = 0;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const nearStation = () => distance(position, room.station) < .78;
  const nearExit = () => distance(position, room.exit) < .65;
  function announce(text) { if (status.textContent !== text) status.textContent = text; }
  function focus() { if (!destroyed) canvas.focus({ preventScroll: true }); }
  function setPaused(value) {
    const next = Boolean(value);
    if (paused === next) return;
    paused = next; shell.classList.toggle("is-paused", paused);
    if (paused && !hostWelcome.hidden) {
      welcomeDismissed = true;
      hostWelcome.hidden = true;
    }
    stationButton.disabled = paused; stationPin.disabled = paused;
    keys.clear(); touchKeys.clear(); route = []; routeIntent = null; walking = false;
    canvas.dataset.walking = "false";
    shell.querySelectorAll(".is-held").forEach(button => button.classList.remove("is-held"));
    if (!paused) { busy = false; focus(); }
  }
  function leave() { if (destroyed || busy) return; busy = true; setPaused(true); onExit(placeId); }
  function startLesson() {
    if (destroyed || paused || busy) return;
    if (!nearStation()) { walkTo(room.station, "station"); return; }
    busy = true; setPaused(true); onLesson(placeId);
  }
  function walkTo(target, intent = null) {
    if (paused || destroyed) return;
    const planned = planInteriorRoute(room, position, target);
    if (!planned.length) { announce("Choose a clear place on the floor."); return; }
    seated = null;
    route = planned.slice(1); routeIntent = intent; keys.clear(); touchKeys.clear();
    announce(intent === "station" ? `Walk to ${room.stationName.toLowerCase()}.` : "Exploring…"); focus();
  }
  function takeSeat(seat) {
    seated = seat;
    route = []; routeIntent = null;
    announce("Seated · Walk to stand up.");
  }
  function visitCushion(seat) {
    if (seated === seat) { seated = null; announce("Standing up."); }
    else if (distance(position, seat) < .035) takeSeat(seat);
    else walkTo(seat, seat);
  }
  function interact() {
    const cushion = seated || seats.find(seat => distance(position, seat) < .70);
    if (cushion) visitCushion(cushion);
    else if (nearStation()) startLesson();
    else if (nearExit()) leave();
    else walkTo(room.station, "station");
  }
  listen(shell.querySelector(".interior-leave"), "click", leave);
  listen(stationButton, "click", startLesson);
  listen(stationPin, "click", startLesson);
  listen(exitPin, "click", () => nearExit() ? leave() : walkTo(room.exit, "exit"));

  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch (error) {
    shell.classList.add("interior-unavailable");
    announce("This device cannot display the room. You can still practise.");
    stationButton.textContent = room.action;
    // The explicit fallback button remains usable; failure never auto-launches.
    stationButton.replaceWith(stationButton.cloneNode(true));
    listen(shell.querySelector(".interior-start"), "click", () => onLesson(placeId));
    hostWelcome.hidden = false;
    // In the static room the host welcomes the visitor at the entrance.
    queueMicrotask(() => { if (!destroyed && !paused) onWelcome(welcome); });
    onError(error);
    return { dispose, destroy: dispose, focus, setPaused, setProfile() {},
      getState: () => ({ placeId, ready: false, unavailable: true, destroyed }) };
  }
  scene = new THREE.Scene(); scene.background = new THREE.Color(room.background);
  const camera = new THREE.OrthographicCamera(-8, 8, 6, -6, .1, 80);
  camera.position.set(11, 13, 15); camera.lookAt(0, .7, 0); camera.updateMatrixWorld(true);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  scene.add(new THREE.HemisphereLight("#fff9ed", "#a19c90", 2.05));
  const light = new THREE.DirectionalLight("#fff2dd", 2.65); light.position.set(3, 10, 6);
  light.castShadow = true; light.shadow.mapSize.set(1024, 1024); light.shadow.camera.left = -9; light.shadow.camera.right = 9;
  light.shadow.camera.top = 9; light.shadow.camera.bottom = -9; light.shadow.normalBias = .035; scene.add(light);
  const fill = new THREE.DirectionalLight("#dce9ee", .95); fill.position.set(-6, 5, -3); scene.add(fill);
  const art = createInteriorScene(placeId); scene.add(art.root);
  const avatar = createAvatarModel(profile); avatar.scale.setScalar(.43); avatar.position.set(position.x, .015, position.z); scene.add(avatar);
  const yu = createYuModel(); yu.scale.setScalar(.68);
  let yuPosition = { x: position.x, z: Math.min(4.2, position.z + .55) };
  if (!canStandInside(room, yuPosition)) yuPosition = { ...position };
  yu.position.set(yuPosition.x, .015, yuPosition.z); scene.add(yu);
  const resident = createIndoorHostSprite(residentId, camera, placeId);
  resident.scale.setScalar(avatar.scale.x / MAP_TRAVELLER_SCALE);
  resident.position.set(room.residentPosition.x, .015, room.residentPosition.z);
  resident.userData.faceVisitor(position);
  scene.add(resident);
  const travellerMarker = new THREE.Mesh(new THREE.RingGeometry(.29, .36, 32),
    new THREE.MeshBasicMaterial({ color: "#fff3b3", transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false }));
  travellerMarker.rotation.x = -Math.PI / 2; scene.add(travellerMarker);
  const follower = [{ ...position }];
  let trailLength = distance(yuPosition, position), gait = 0;
  const destinationMarker = new THREE.Mesh(new THREE.RingGeometry(.2, .26, 32),
    new THREE.MeshBasicMaterial({ color: "#b66a43", transparent: true, opacity: .75, side: THREE.DoubleSide, depthWrite: false }));
  destinationMarker.rotation.x = -Math.PI / 2; destinationMarker.position.y = .025; destinationMarker.visible = false; scene.add(destinationMarker);
  const stationMarker = new THREE.Mesh(new THREE.RingGeometry(.36, .41, 40),
    new THREE.MeshBasicMaterial({ color: "#d1a75f", transparent: true, opacity: .75, side: THREE.DoubleSide, depthWrite: false }));
  stationMarker.rotation.x = -Math.PI / 2; stationMarker.position.set(room.station.x, .025, room.station.z); scene.add(stationMarker);
  let width = 0, height = 0;
  const projected = new THREE.Vector3();
  function placePin(element, point, offsetX, offsetY) {
    projected.copy(point).project(camera);
    const edge = element.offsetWidth / 2 + 8;
    const x = THREE.MathUtils.clamp((projected.x + 1) * width / 2 + offsetX, edge, Math.max(edge, width - edge));
    const y = THREE.MathUtils.clamp((1 - projected.y) * height / 2 + offsetY, 100, height - 115);
    element.style.left = Math.round(x - element.offsetWidth / 2) + "px";
    element.style.top = Math.round(y - element.offsetHeight) + "px";
  }
  function resize() {
    if (destroyed) return;
    const nextWidth = Math.max(1, shell.clientWidth), nextHeight = Math.max(1, shell.clientHeight);
    if (width === nextWidth && height === nextHeight) return;
    width = nextWidth; height = nextHeight;
    renderer.setSize(width, height, false);
    const box = new THREE.Box3().setFromObject(art.root);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse);
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    const aspect = width / height, half = Math.max((maxY - minY) / 2, (maxX - minX) / (2 * aspect)) * 1.17;
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2 + .35;
    camera.left = cx - half * aspect; camera.right = cx + half * aspect;
    camera.top = cy + half; camera.bottom = cy - half; camera.updateProjectionMatrix();
    positionPins();
  }
  function positionWelcome() {
    if (hostWelcome.hidden) return;
    // Project the top of this host’s sprite. The tail keeps pointing at the
    // speaker when the bubble has to move sideways near the screen edge.
    projected.copy(resident.position);
    projected.y += 1.48 * resident.scale.y;
    projected.project(camera);
    const x = (1 + projected.x) * width / 2;
    const y = (1 - projected.y) * height / 2;
    const w = hostWelcome.offsetWidth, h = hostWelcome.offsetHeight;
    const limit = left => THREE.MathUtils.clamp(left, 10, Math.max(10, width - w - 10));
    const pinLeft = stationPin.offsetLeft, pinTop = stationPin.offsetTop;
    const pinRight = pinLeft + stationPin.offsetWidth, pinBottom = pinTop + stationPin.offsetHeight;
    let top = y - h - 12;
    const positions = [limit(x - w / 2), limit(x - 18), limit(x - w + 18)];
    const clear = left => left >= pinRight + 5 || left + w <= pinLeft - 5 ||
      top >= pinBottom + 5 || top + h <= pinTop - 5;
    let left = positions.find(clear);
    if (left === undefined) { left = positions[0]; top = Math.min(top, pinTop - h - 8); }
    top = Math.max(4, top);
    hostWelcome.style.left = Math.round(left) + "px";
    hostWelcome.style.top = Math.round(top) + "px";
    hostWelcome.style.setProperty("--tail-x", Math.round(THREE.MathUtils.clamp(x - left, 12, w - 12)) + "px");
  }
  function positionPins() {
    if (destroyed) return;
    placePin(stationPin, art.stationAnchor, 0, -28);
    placePin(exitPin, art.exitAnchor, width < 550 ? -42 : -76, 15);
    positionWelcome();
  }
  const observer = new ResizeObserver(resize); observer.observe(shell); cleanups.push(() => observer.disconnect()); resize();
  document.fonts?.ready.then(positionPins);
  const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
  let pointerDown = null;
  listen(canvas, "pointerdown", event => { if (event.button !== 0) return; pointerDown = { x: event.clientX, y: event.clientY }; focus(); });
  listen(canvas, "pointerup", event => {
    if (!pointerDown || paused || Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 9) { pointerDown = null; return; }
    pointerDown = null;
    const rect = canvas.getBoundingClientRect(); pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects([art.root, resident], true)[0];
    if (!hit) return;
    let object = hit.object;
    while (object && object !== art.root) {
      if (object === resident) { startLesson(); return; }
      if (object.userData.seat) { visitCushion(object.userData.seat); return; }
      if (object.userData.fixture === room.fixtures[0]) { startLesson(); return; }
      object = object.parent;
    }
    walkTo({ x: hit.point.x, z: hit.point.z });
  });
  const keyMap = { arrowup: "up", w: "up", arrowdown: "down", s: "down", arrowleft: "left", a: "left", arrowright: "right", d: "right" };
  listen(shell, "keydown", event => {
    if (paused) return;
    const key = event.key.toLowerCase();
    if (keyMap[key]) { event.preventDefault(); event.stopPropagation(); keys.add(keyMap[key]); route = []; routeIntent = null; }
    else if (key === "escape") { event.preventDefault(); event.stopPropagation(); leave(); }
    else if ((key === "e" || key === "enter" || key === " ") && !event.target.closest("button")) {
      event.preventDefault(); event.stopPropagation(); if (!event.repeat) interact();
    }
  });
  listen(shell, "keyup", event => { const key = keyMap[event.key.toLowerCase()]; if (key) { keys.delete(key); event.preventDefault(); event.stopPropagation(); } });
  listen(window, "blur", () => { keys.clear(); touchKeys.clear(); });
  listen(document, "visibilitychange", () => { if (document.hidden) { keys.clear(); touchKeys.clear(); } });
  for (const button of shell.querySelectorAll("[data-walk]")) {
    listen(button, "pointerdown", event => { if (paused) return; event.preventDefault(); button.setPointerCapture(event.pointerId);
      touchKeys.set(event.pointerId, button.dataset.walk); route = []; routeIntent = null; button.classList.add("is-held"); });
    const release = event => { touchKeys.delete(event.pointerId); button.classList.remove("is-held"); };
    listen(button, "pointerup", release); listen(button, "pointercancel", release); listen(button, "lostpointercapture", release);
  }
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  canvas.dataset.place = placeId;
  let last = performance.now(), elapsed = 0, previousNear = null, welcomedAt = null;
  function frame(now) {
    if (destroyed) return;
    const dt = Math.max(0, Math.min((now - last) / 1000, .08)); last = now;
    // A covered room retains its state, but spends no GPU work rendering under
    // lesson dialogs or while the browser tab is hidden.
    if (paused || document.hidden) { raf = requestAnimationFrame(frame); return; }
    if (!paused && !document.hidden) {
      elapsed += dt;
      const before = { ...position }, controls = new Set([...keys, ...touchKeys.values()]);
      const dx = Number(controls.has("right")) - Number(controls.has("left"));
      const dz = Number(controls.has("down")) - Number(controls.has("up"));
      let result = { position, trace: [position] };
      if (dx || dz) {
        if (seated) { seated = null; announce("Exploring…"); }
        // Camera-relative arrows: the same normalised speed for diagonal input.
        const angle = Math.atan2(camera.position.x, camera.position.z);
        result = moveInside(room, position, { x: dx * Math.cos(angle) + dz * Math.sin(angle), z: -dx * Math.sin(angle) + dz * Math.cos(angle) }, INTERIOR_WALK_SPEED * dt);
      } else if (route.length) {
        result = advanceInteriorRoute(position, route, INTERIOR_WALK_SPEED * dt);
        route = route.slice(result.consumed);
        if (!route.length) {
          if (routeIntent === "exit") { leave(); if (destroyed) return; }
          else if (routeIntent === "station") announce(`Ready? ${room.action}.`);
          else if (seats.includes(routeIntent)) takeSeat(routeIntent);
          routeIntent = null;
        }
      }
      position = result.position;
      for (let i = 1; i < result.trace.length; i++) {
        const point = result.trace[i], length = distance(result.trace[i - 1], point);
        if (length > 1e-7) { follower.push({ ...point }); trailLength += length; }
      }
      const moved = distance(before, position); walking = moved > 1e-6;
      // Allow visitors to step onto the soft, low cushions from any side.
      let cushionHeight = 0;
      for (const seat of seats) {
        const d = distance(position, seat);
        cushionHeight = Math.max(cushionHeight, .16 * THREE.MathUtils.clamp((.43 - d) / .17, 0, 1));
      }
      const targetPose = seated ? 1 : 0;
      sittingBlend = reduceMotion.matches ? targetPose : THREE.MathUtils.lerp(sittingBlend, targetPose, -Math.expm1(-13 * dt));
      avatar.position.set(position.x, .015 + cushionHeight - .27 * sittingBlend, position.z);
      travellerMarker.position.set(position.x, .025 + cushionHeight, position.z);
      travellerMarker.visible = !seated;
      if (walking) { avatar.rotation.y = Math.atan2(position.x - before.x, position.z - before.z); gait += moved * 3.1; }
      if (seated) avatar.rotation.y = seated.facing;
      avatar.userData.legs.forEach((leg, i) => {
        const stride = walking ? Math.sin(gait + i * Math.PI) * .3 : 0;
        leg.rotation.x = THREE.MathUtils.lerp(stride, -1.24, sittingBlend);
        leg.rotation.z = (i ? 1 : -1) * .31 * sittingBlend;
      });
      if (canvas.dataset.seated !== String(Boolean(seated))) canvas.dataset.seated = String(Boolean(seated));
      const yuBefore = { ...yuPosition };
      const follow = advanceInteriorRoute(yuPosition, follower, Math.min(Math.max(0, trailLength - .75), INTERIOR_WALK_SPEED * dt));
      yuPosition = follow.position; follower.splice(0, follow.consumed);
      const yuMoved = follow.trace.slice(1).reduce((sum, p, i) => sum + distance(follow.trace[i], p), 0);
      trailLength = Math.max(0, trailLength - yuMoved); yu.position.set(yuPosition.x, .015, yuPosition.z);
      if (yuMoved > 1e-6) yu.rotation.y = Math.atan2(yuPosition.x - yuBefore.x, yuPosition.z - yuBefore.z);
      yu.userData.setWalking(yuMoved > 1e-6, yuMoved); yu.userData.animate(elapsed);
      const nearResident = distance(position, room.residentPosition) <= 3.2;
      if (nearResident || nearStation()) {
        resident.userData.faceVisitor(position, reduceMotion.matches ? 1 : -Math.expm1(-6 * dt));
        if (welcomedAt === null) {
          welcomedAt = elapsed;
          hostWelcome.hidden = false;
          positionWelcome();
          onWelcome(welcome);
        }
      }
      const greetingTime = welcomedAt === null ? Infinity : elapsed - welcomedAt;
      if (welcomedAt !== null && !welcomeDismissed) {
        const holdBubble = greetingTime < Math.max(3.8, welcome.zh.length * .36) || isWelcomeSpeaking();
        if (hostWelcome.hidden === holdBubble) {
          hostWelcome.hidden = !holdBubble;
          if (holdBubble) positionWelcome();
        }
      }
      resident.userData.animate({ elapsed, moving: false, distanceMoved: 0,
        nearby: nearResident, reducedMotion: reduceMotion.matches, greetingTime });
      art.animate(elapsed, reduceMotion.matches);
    }
    const near = nearStation();
    if (near !== previousNear) {
      stationLabel.textContent = near ? room.action : `Walk to ${room.stationName.toLowerCase()}`;
      canvas.dataset.nearStation = String(near);
      stationPin.classList.toggle("is-near", near); previousNear = near;
    }
    destinationMarker.visible = route.length > 0;
    if (route.length) destinationMarker.position.set(route.at(-1).x, .025, route.at(-1).z);
    stationMarker.material.opacity = near ? .9 : .5;
    if (canvas.dataset.walking !== String(walking)) canvas.dataset.walking = String(walking);
    if (walking || !ready) canvas.dataset.position = `${position.x.toFixed(3)},${position.z.toFixed(3)}`;
    renderer.render(scene, camera); framesRendered++;
    if (!ready) { ready = true; focus(); onReady({ placeId }); if (destroyed) return; }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  function dispose() {
    if (destroyed) return; destroyed = true;
    cancelAnimationFrame(raf); cleanups.forEach(fn => fn()); keys.clear(); touchKeys.clear();
    if (scene) {
      const geometries = new Set(), materials = new Set(), textures = new Set();
      scene.traverse(object => {
        if (object.geometry) geometries.add(object.geometry);
        for (const material of (Array.isArray(object.material) ? object.material : object.material ? [object.material] : [])) {
          materials.add(material); for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
        }
        object.shadow?.map?.dispose();
      });
      textures.forEach(t => t.dispose()); geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
    }
    renderer?.dispose(); renderer?.forceContextLoss(); shell.remove();
  }
  return { dispose, destroy: dispose, focus, setPaused,
    setProfile(next) { if (!destroyed) avatar.userData.setAppearance(next); },
    getState: () => ({ placeId, ready, destroyed, paused, walking, seated: Boolean(seated), framesRendered, position: { ...position },
      nearStation: nearStation(), nearExit: nearExit(), routeLength: route.length }),
  };
}

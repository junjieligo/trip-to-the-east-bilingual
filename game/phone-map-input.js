import { snapToWalkway } from "./navigation.js?v=1.16";
import { Box3 } from "./vendor/three.module.js";

// The desktop hit boxes fill the space above sloping roofs and between stilts.
// On small screens those gaps can expose an entire walkable lane.
export function createPhoneBuildingPicker(hitBoxes) {
  const buildings = hitBoxes.map(proxy => {
    const group = proxy.parent;
    const meshes = [];
    group.traverseVisible(mesh => {
      if (mesh.isMesh && mesh !== proxy) meshes.push(mesh);
    });
    const bounds = new Box3().setFromObject(group).expandByScalar(0.2);
    return { proxy, meshes, bounds };
  });
  return raycaster => {
    let nearest = null;
    for (const { proxy, bounds, meshes } of buildings) {
      if (!raycaster.ray.intersectsBox(bounds)) continue;
      const hit = raycaster.intersectObjects(meshes, false).find(hit => {
        const paint = Array.isArray(hit.object.material)
          ? hit.object.material[hit.face.materialIndex] : hit.object.material;
        return hit.object.visible && paint.visible && paint.opacity > 0.001;
      });
      if (hit && (!nearest || hit.distance < nearest.distance)) {
        nearest = { object: proxy, distance: hit.distance };
      }
    }
    return nearest;
  };
}

// Use CSS pixels so a high-density screen still allows a little finger drift.
const TAP_SLOP = 12;
export function createPhoneMapGesture() {
  const pointers = new Set();
  let start = null;
  let dragged = false;
  function begin(event, angle) {
    pointers.add(event.pointerId);
    if (pointers.size > 1 || event.isPrimary === false) {
      start = null;
      return;
    }
    start = { id: event.pointerId, x: event.clientX, y: event.clientY, angle };
    dragged = false;
  }
  function move(event) {
    if (!start || start.id !== event.pointerId) return null;
    const dx = event.clientX - start.x;
    if (Math.hypot(dx, event.clientY - start.y) > TAP_SLOP) dragged = true;
    if (!dragged) return null;
    return start.angle - dx * 0.007;
  }
  function end(event) {
    const tapped = start?.id === event.pointerId && !dragged &&
      Math.hypot(event.clientX - start.x, event.clientY - start.y) <= TAP_SLOP;
    cancel(event);
    return tapped;
  }
  function cancel(event) {
    if (event) pointers.delete(event.pointerId);
    else pointers.clear();
    if (!event || start?.id === event.pointerId) start = null;
  }
  return { begin, move, end, cancel };
}

function firstTarget({ building, paths }) {
  for (const hit of paths) {
    if (building && hit.distance >= building.distance) break;
    const point = snapToWalkway(hit.point, 0.65);
    if (point) return { point };
  }
  return building ? { place: building.object.userData.place } : null;
}

export function resolvePhoneMapTap(x, y, cast) {
  const direct = firstTarget(cast(x, y));
  if (direct) return direct;
  // Just outside a narrow pavement, accept a nearby visible part of that path.
  // Only an intentional direct hit can activate a building.
  for (const [dx, dy] of [[0, -7], [0, 7], [-7, 0], [7, 0], [-7, -7], [7, -7], [-7, 7], [7, 7]]) {
    const nearby = firstTarget(cast(x + dx, y + dy));
    if (nearby?.point) return nearby;
  }
  return null;
}

const directions = new Set(["up", "down", "left", "right"]);
const STEP_SECONDS = 0.12;
export function createPhoneWalkingInput() {
  let direction = null, held = false, remaining = 0;
  function set(value, { cancel = false } = {}) {
    if (value === null) {
      held = false;
      if (cancel || remaining <= 0) {
        direction = null;
        remaining = 0;
      }
      return true;
    }
    if (!directions.has(value)) return false;
    direction = value;
    remaining = STEP_SECONDS;
    held = true;
    return true;
  }
  function consume(delta) {
    if (!direction) return null;
    const seconds = held ? delta : Math.min(delta, remaining);
    const step = { direction, seconds };
    remaining = Math.max(0, remaining - seconds);
    if (!held && remaining === 0) direction = null;
    return step;
  }
  return { set, consume };
}

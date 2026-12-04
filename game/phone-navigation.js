import { iconMarkup } from "./ui-icons.js?v=1.15";

export function isPhoneNavigation(view = window) {
  const { navigator, screen } = view;
  const agent = navigator.userAgent;
  if (/iPhone|iPod/i.test(agent)) return true;

  // A narrow browser window or an iPad in Split View retains its tablet or
  // desktop identity. Use the device screen only after checking a mobile UA.
  const mobile = navigator.userAgentData?.mobile || /Android.*Mobile/i.test(agent);
  return Boolean(mobile && Math.min(screen.width, screen.height) <= 600 &&
    (navigator.maxTouchPoints > 0 || view.matchMedia("(any-pointer: coarse)").matches));
}

export function mountPhoneNavigation(world) {
  if (typeof world?.setPhoneDirection !== "function" || !isPhoneNavigation() ||
    document.querySelector(".phone-dpad")) return;

  const explore = document.getElementById("explore-screen");
  const app = document.getElementById("app");
  const camera = explore.querySelector(".world-controls");
  const hint = explore.querySelector(".explore-hint");
  const dock = document.createElement("div");
  dock.className = "phone-controls";
  const pad = document.createElement("div");
  pad.className = "phone-dpad";
  pad.setAttribute("role", "group");
  pad.setAttribute("aria-label", "Walk around Chongqing");
  for (const direction of ["up", "left", "down", "right"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.phoneDirection = direction;
    button.setAttribute("aria-label", "Walk " + direction);
    button.innerHTML = iconMarkup("arrow-" + (direction === "down" ? "up" : direction));
    pad.append(button);
  }
  camera.before(dock);
  dock.append(pad, camera, hint);
  camera.setAttribute("role", "group");
  camera.setAttribute("aria-label", "Map view");
  hint.textContent = "Tap a path or hold an arrow to walk. Drag the map to turn.";
  explore.querySelector("#world").setAttribute("aria-label",
    "Chongqing map. Tap a path to walk or a place to visit. Drag to turn the map. Walking buttons follow the map.");
  document.body.classList.add("phone-navigation");

  let held = null;
  function release(cancel) {
    if (!held) return;
    const { button, pointer } = held;
    held = null;
    button.classList.remove("held");
    world.setPhoneDirection(null, { cancel });
    if (button.hasPointerCapture(pointer)) button.releasePointerCapture(pointer);
  }
  pad.addEventListener("pointerdown", (event) => {
    const button = event.target.closest("button");
    if (!button || held || event.button !== 0 || app.inert || explore.inert) return;
    event.preventDefault();
    if (!world.setPhoneDirection(button.dataset.phoneDirection)) return;
    held = { button, pointer: event.pointerId };
    button.classList.add("held");
    button.setPointerCapture(event.pointerId);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    pad.addEventListener(type, (event) => {
      if (event.pointerId === held?.pointer) release(type !== "pointerup");
    });
  }
  pad.addEventListener("click", (event) => {
    // Keyboard and assistive activations produce a click without a preceding
    // pointer press. Touch-generated clicks already moved the traveller.
    const button = event.target.closest("button");
    if (button && event.detail === 0 && !app.inert && !explore.inert) {
      world.stepPhoneDirection(button.dataset.phoneDirection);
    }
  });
  window.addEventListener("blur", () => release(true));
  window.addEventListener("pagehide", () => release(true));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) release(true);
  });
  const observer = new MutationObserver(() => {
    if (app.inert || explore.inert) release(true);
  });
  observer.observe(app, { attributes: true, attributeFilter: ["inert"] });
  observer.observe(explore, { attributes: true, attributeFilter: ["inert"] });
}

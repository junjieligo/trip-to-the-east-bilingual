// Both the room sprite and lesson stills come from the same hand-drawn grid.
// Resolving these relative to this module also supports the GitHub Pages mirror.
const roles = new Set(["xiaohe", "grandma", "lee", "alan"]);
function imageURL(residentId, placeId, suffix) {
  let role = roles.has(residentId) ? residentId : "xiaohe";
  if (role === "grandma" && placeId === "culture") role = "grandma-lantern";
  return new URL(`./assets/room-hosts/${role}${suffix}.png?v=1.56`, import.meta.url).href;
}

export const indoorHostImage = (residentId, placeId) => imageURL(residentId, placeId, "-front");
export const indoorHostAtlas = (residentId, placeId) => imageURL(residentId, placeId, "");

export function indoorHostPortrait(residentId, placeId) {
  return `<img class="indoor-host-portrait" src="${imageURL(residentId, placeId, "-portrait")}" alt="" draggable="false" />`;
}

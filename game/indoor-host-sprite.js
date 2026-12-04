import * as THREE from "./vendor/three.module.js";
import { indoorHostAtlas } from "./indoor-host-art.js?v=1.56";

export { indoorHostPortrait } from "./indoor-host-art.js?v=1.56";

const directions = ["front", "front-right", "right", "back-right", "back", "back-left", "left", "front-left"];
const columns = directions.length;
const rows = 4;
const turn = Math.PI * 2;
const step = turn / columns;
const deltaAngle = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// Sprite coordinates are camera-relative, so "front" always looks out at the
// viewer. A small margin prevents oscillation at the edge between two drawings.
export function chooseHostDirection(relativeAngle, previous) {
  if (previous !== undefined && Math.abs(deltaAngle(relativeAngle, previous * step)) < step * .56) return previous;
  return THREE.MathUtils.euclideanModulo(Math.round(relativeAngle / step), columns);
}

export function createIndoorHostSprite(residentId, camera, placeId) {
  const actor = new THREE.Group();
  actor.name = `resident-${residentId}`;
  const material = new THREE.SpriteMaterial({
    transparent: true, alphaTest: .45, toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.name = "indoor-pixel-host";
  const height = residentId === "grandma" ? 1.39 : 1.46;
  sprite.scale.set(height * 32 / 44, height, 1);
  sprite.center.set(.5, 1 / 44); // lowest shoe pixel lies on the floor
  sprite.visible = false;
  actor.add(sprite);
  const texture = new THREE.TextureLoader().load(indoorHostAtlas(residentId, placeId), () => {
    sprite.visible = true;
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.repeat.set(1 / columns, 1 / rows);
  material.map = texture;

  // The sprite is unlit to keep its hand-painted palette. A small contact
  // shadow grounds both shoes, including where an orthographic card is edge-on.
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(.25, 24),
    new THREE.MeshBasicMaterial({color:0x645447, transparent:true, opacity:.17, depthWrite:false}));
  shadow.scale.set(1, .60, 1);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = .003;
  actor.add(shadow);

  let direction, row = 0;
  const phase = {xiaohe:.12,grandma:1.82,lee:.95,alan:2.91}[residentId] || 0;
  function drawFrame() {
    texture.offset.set(direction / columns, (rows - 1 - row) / rows);
    actor.userData.direction = directions[direction];
    actor.userData.frame = row;
  }
  actor.userData.faceVisitor = (visitor, ease = 1) => {
    const dx = visitor.x - actor.position.x;
    const dz = visitor.z - actor.position.z;
    if (Math.hypot(dx, dz) < .001) return;
    const goal = Math.atan2(dx, dz);
    actor.rotation.y += deltaAngle(goal, actor.rotation.y) * ease;
    const cameraHeading = Math.atan2(camera.position.x, camera.position.z);
    const next = chooseHostDirection(actor.rotation.y - cameraHeading, direction);
    if (next !== direction) { direction = next; drawFrame(); }
  };
  actor.userData.animate = ({elapsed, greetingTime = Infinity, reducedMotion}) => {
    let pose = 0;
    if (!reducedMotion) {
      const time = elapsed + phase;
      if (greetingTime >= .18 && greetingTime < .64) pose = 3;
      else if ((time % 5.25) < .14) pose = 1;
      else if ((time % 3.7) > 2.65) pose = 2;
    }
    if (row !== pose) { row = pose; drawFrame(); }
  };
  direction = 0;
  drawFrame();
  return actor;
}

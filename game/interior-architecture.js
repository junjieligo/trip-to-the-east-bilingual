import * as THREE from './vendor/three.module.js';

// Ten rush mats form one floor. Each pair of cells changes the weave direction.
function layTeaMats(architecture) {
  const width = 512, height = 256;
  const pixels = new Uint8Array(width * height * 4);
  for (let v = 0; v < height; v++) for (let u = 0; u < width; u++) {
    const edge = Math.min(v, height - 1 - v);
    const bound = edge < 12;
    const base = bound ? [86, 100, 71] : [184, 164, 115];
    const strand = Math.sin(u * Math.PI / 3) * 6;
    const braid = ((Math.floor(u / 3) + Math.floor(v / 7)) % 2) * 3;
    const binding = edge === 3 || edge === 9 ? 13 : (u + v) % 6 < 2 ? 3 : 0;
    const value = bound ? binding : strand + braid + Math.sin(v * .19) * 2;
    const i = (v * width + u) * 4;
    for (let c = 0; c < 3; c++) pixels[i + c] = base[c] + value;
    pixels[i + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 1 });
  const mats = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material, 10);
  mats.name = 'cafe-floor-pattern';
  mats.receiveShadow = true;
  const unitX = 11.55 / 5, unitZ = 9.5 / 4;
  const pairs = [[0,0,2,1],[2,0,1,2],[3,0,2,1],[0,1,1,2],[1,1,1,2],
    [3,1,1,2],[4,1,1,2],[2,2,1,2],[0,3,2,1],[3,3,2,1]];
  const plane = new THREE.Object3D();
  for (const [i, [col, row, cols, rows]] of pairs.entries()) {
    const x = (col + cols / 2 - 2.5) * unitX;
    const z = (row + rows / 2 - 2) * unitZ;
    const longX = cols === 2;
    plane.position.set(x, -.008, z);
    plane.rotation.set(-Math.PI / 2, 0, longX ? 0 : Math.PI / 2);
    plane.scale.set((longX ? cols * unitX : rows * unitZ) - .021,
      (longX ? rows * unitZ : cols * unitX) - .021, 1);
    plane.updateMatrix();
    mats.setMatrixAt(i, plane.matrix);
    mats.setColorAt(i, new THREE.Color(['#fffaf1', '#f8f2dd', '#f5f2d9'][i % 3]));
  }
  architecture.add(mats);
}

// Five deliberately different cutaway buildings. Decorative architecture stays
// outside the visitor bounds; furnishings inside those bounds are defined by
// interior-navigation.js. No ceiling or front lintel hides the walking player.
export function createRoomArchitecture(root, room, placeId, kit) {
  const { mesh, box, cylinder, ball, tube, lantern } = kit;
  const architecture = new THREE.Group(); architecture.name = `architecture-${placeId}`; root.add(architecture);
  const makeGroup = name => { const g = new THREE.Group(); g.name = name; architecture.add(g); return g; };
  const wood = placeId === 'cafe' ? '#725f42' : placeId === 'gate' ? '#596f69' : '#654839';
  const floorColours = {
    hotpot: ['#a6674d', '#b67653', '#b47f62', '#98624c'],
    cafe: ['#c5b88c', '#d0c19b', '#bbaf83', '#c4b991'],
    market: ['#bbac8c', '#c9b994', '#b5a68a', '#c2b594'],
    gate: ['#8d9f9f', '#a0aeaa', '#91a6a3', '#afbbb2'],
    culture: ['#9d7058', '#a67b5c', '#956c58', '#b18a67'],
  }[placeId];
  const shape = new THREE.Shape();
  shape.moveTo(-5.6, -5); shape.lineTo(5.6, -5); shape.lineTo(6, -4.6);
  shape.lineTo(6, 4.6); shape.lineTo(5.6, 5); shape.lineTo(-5.6, 5);
  shape.lineTo(-6, 4.6); shape.lineTo(-6, -4.6); shape.closePath();
  const floorGeo = new THREE.ExtrudeGeometry(shape, { depth: .22, bevelEnabled: false });
  floorGeo.rotateX(-Math.PI / 2); floorGeo.translate(0, -.24, 0);
  const floor = mesh(root, floorGeo, floorColours[0], 0, 0, 0); floor.name = 'interior-floor';
  floor.castShadow = false;
  // Single instanced mesh gives each floor a tactile pattern without hundreds
  // of extra draw calls. Seams sit below foot level, never raised trip hazards.
  if (placeId === 'cafe') {
    layTeaMats(architecture);
  } else {
    const nx = placeId === 'market' ? 13 : 10;
    const nz = placeId === 'market' ? 11 : 13;
    const tw = 11.5 / nx, td = 9.5 / nz;
    const tileGeometry = new THREE.BoxGeometry(tw - .028, .018, td - .025);
    const tileMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .95 });
    const tiles = new THREE.InstancedMesh(tileGeometry, tileMaterial, nx * nz);
    tiles.name = `${placeId}-floor-pattern`; tiles.receiveShadow = true;
    const matrix = new THREE.Matrix4();
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const index = j * nx + i;
      matrix.makeTranslation(-5.75 + tw * (i + .5), -.013, -4.75 + td * (j + .5));
      tiles.setMatrixAt(index, matrix); tiles.setColorAt(index, new THREE.Color(floorColours[(i * 3 + j * 5) % floorColours.length]));
    }
    architecture.add(tiles);
  }
  for (const x of [-5.85, 5.85]) box(architecture, .16, .075, 9.5, x, -.015, 0, wood);
  for (const z of [-4.86, 4.86]) box(architecture, 11.6, .075, .16, 0, -.015, z, wood);
  // The threshold is a low, open cutaway. The former tall front doorway hid
  // the traveller at spawn; two inlaid strips now define it without occlusion.
  box(architecture, 1.65, .016, .64, 0, .003, 4.15, placeId === 'market' ? '#9b7352' : '#557e71');
  for (const x of [-.78, .78]) box(architecture, .045, .02, .64, x, .012, 4.15, '#d9c79b');

  function bar(p, a, b, radius, colour) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), d = end.clone().sub(start);
    const item = cylinder(p, radius, d.length(), ...(start.add(end).multiplyScalar(.5).toArray()), colour, radius, 8);
    item.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return item;
  }
  function roof(p, x, y, z, width, depth, colour) {
    const g = new THREE.Group(); g.position.set(x, y, z); p.add(g);
    for (const sign of [-1, 1]) {
      const vertices = [-width / 2, .05, sign * depth / 2, width / 2, .05, sign * depth / 2,
        width / 2, .53, 0, -width / 2, .53, 0];
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geo.setIndex(sign > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]); geo.computeVertexNormals();
      mesh(g, geo, colour, 0, 0, 0, { side: THREE.DoubleSide });
      for (let i = 0; i < Math.round(width / .28); i++) {
        const xx = -width / 2 + .1 + i * .28;
        bar(g, [xx, .065, sign * depth / 2], [xx, .55, 0], .018, '#99ad8b');
      }
      tube(g, [[-width / 2, .18, sign * depth / 2], [-width / 2 + .5, .04, sign * depth / 2],
        [width / 2 - .5, .04, sign * depth / 2], [width / 2, .18, sign * depth / 2]], .055, '#b8ba8c');
    }
    bar(g, [-width / 2, .56, 0], [width / 2, .56, 0], .065, '#b6b58a');
    return g;
  }
  function wall(p, height, colour, width = 11.7) {
    box(p, width, height, .18, 0, height / 2, -4.83, colour);
    box(p, width + .06, .13, .22, 0, height + .01, -4.83, wood);
  }
  function post(p, x, z, height, colour = wood) {
    box(p, .22, height, .23, x, height / 2, z, colour);
    box(p, .35, .15, .35, x, .075, z, '#a9a38b');
    box(p, .36, .13, .29, x, height - .22, z, colour);
  }
  function plaque(p, x, y, z, width = 2.6, colour = room.accent) {
    box(p, width, .58, .09, x, y, z, wood);
    box(p, width - .1, .48, .025, x, y, z + .058, colour);
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 160;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    ctx.fillStyle = '#f7e2b5'; ctx.font = '600 82px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(room.name, 384, 85);
    const texture = new THREE.CanvasTexture(canvas);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(width - .2, .44), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
    label.position.set(x, y, z + .076); p.add(label);
  }
  function framedWindow(p, x, y, z, width, height, octagonal = false) {
    const group = new THREE.Group(); group.name = `${placeId}-window`; group.position.set(x, y, z); p.add(group);
    const geo = octagonal ? new THREE.CircleGeometry(width / 2, 8) : new THREE.PlaneGeometry(width, height);
    mesh(group, geo, '#adc6b6', 0, 0, 0);
    if (octagonal) {
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, b = (i + 1) * Math.PI / 4;
        bar(group, [Math.cos(a) * width / 2, Math.sin(a) * width / 2, .04], [Math.cos(b) * width / 2, Math.sin(b) * width / 2, .04], .055, wood); }
      for (const dx of [-.25, .25]) box(group, .045, height * .8, .045, dx, 0, .045, wood);
      box(group, width * .85, .045, .045, 0, 0, .045, wood);
    } else {
      for (const xx of [-width / 2, 0, width / 2]) box(group, .07, height + .1, .07, xx, 0, .04, wood);
      for (const yy of [-height / 2, 0, height / 2]) box(group, width + .1, .07, .07, 0, yy, .04, wood);
    }
    group.userData.window = true; return group;
  }
  function hangingLantern(p, x, y, z, scale, colour, ceiling) {
    bar(p, [x, y + .43 * scale, z], [x, ceiling, z], .012, '#9f8657');
    const light = lantern(p, x, y, z, scale, colour); light.userData.hangingLantern = true; return light;
  }
  function bamboo(p, x, z, height = 2.5) {
    const g = new THREE.Group(); g.position.set(x, 0, z); p.add(g);
    box(g, .32, .35, .55, 0, .175, 0, '#7d8060');
    for (let k = 0; k < 3; k++) {
      const xx = (k - 1) * .085, zz = (k - 1) * .12, h = height - k * .18;
      cylinder(g, .025, h, xx, h / 2, zz, '#678a5c', .025, 7);
      for (let j = 0; j < 5; j++) {
        const yy = .5 + j * .36; cylinder(g, .033, .025, xx, yy, zz, '#b1b67a', .033, 8);
        for (const sign of [-1, 1]) { const leaf = ball(g, xx + sign * .11, yy + .14, zz, .16, .026, .055, '#759564'); leaf.rotation.z = sign * .55; }
      }
    }
  }

  if (placeId === 'hotpot') {
    const g = makeGroup('hotpot-timber-kitchen'); wall(g, 3.45, '#bd7c5e');
    box(g, .18, 2.4, 5.2, -5.85, 1.2, -2.15, '#b88162');
    for (const x of [-5.55, -3.05, 3.05, 5.55]) post(g, x, -4.63, 3.45, '#763c30');
    box(g, 11.5, .18, .28, 0, 3.35, -4.55, '#6b3d30');
    for (let i = 0; i < 17; i++) box(g, .055, 1.08, .06, -5.4 + i * .675, .54, -4.69, '#824d37');
    // Pale kitchen brick and a flared charcoal hood are the main silhouette.
    for (let j = 0; j < 3; j++) for (let i = 0; i < 10; i++)
      box(g, .53, .22, .035, -2.52 + i * .56, 1.4 + j * .25, -4.71, (i + j) % 3 ? '#d9c29d' : '#cbb18b');
    const hood = new THREE.CylinderGeometry(.47, .92, .65, 4, 1); hood.rotateY(Math.PI / 4);
    const chimney = mesh(g, hood, '#4b5c54', -.65, 2.52, -4.25); chimney.scale.set(2, 1, .77);
    box(g, 1.14, .95, .55, -.65, 3.31, -4.39, '#59665b');
    box(g, 2.58, .1, 1.06, -.65, 2.2, -4.25, '#b19466');
    for (const x of [-4.55, -3.95, 3.8, 4.4]) {
      box(g, .34, .95, .045, x, 2.05, -4.7, '#e4c18b');
      for (const y of [1.8, 2.02, 2.24]) box(g, .17, .035, .018, x, y, -4.665, '#9c5e3f');
    }
    for (const [x, y] of [[-5.05, 2.6], [5.0, 2.75]]) hangingLantern(g, x, y, -3.65, .73, '#b94732', 3.45);
    plaque(g, 3.9, 3.05, -4.67, 2.35, '#793c2d');
    // Strings of dried chillies hang on the solid side wall, away from glass.
    for (let i = 0; i < 3; i++) {
      const z = -3.7 + i * .75; bar(g, [-5.68, 1.55, z], [-5.68, 2.45, z], .014, '#aa8b57');
      for (let k = 0; k < 5; k++) { const chili = ball(g, -5.63, 1.66 + k * .15, z + (k % 2 ? .05 : -.05), .055, .13, .045, k % 2 ? '#9c342a' : '#c95a35'); chili.rotation.x = .4; }
    }
  } else if (placeId === 'cafe') {
    const g = makeGroup('tea-moon-window-room');
    // An actual circular opening in the plaster, rather than a circle painted
    // across a solid wall. The inset landscape and lattice sit behind its rim.
    const wallShape = new THREE.Shape(); wallShape.moveTo(-5.85, 0); wallShape.lineTo(5.85, 0); wallShape.lineTo(5.85, 3.65); wallShape.lineTo(-5.85, 3.65); wallShape.closePath();
    const hole = new THREE.Path(); hole.absarc(.35, 2.14, 1.29, 0, Math.PI * 2, true); wallShape.holes.push(hole);
    mesh(g, new THREE.ExtrudeGeometry(wallShape, { depth: .16, bevelEnabled: false, curveSegments: 32 }), '#dbe0c9', 0, 0, -4.9);
    box(g, 11.8, .13, .22, 0, 3.65, -4.82, '#637c61');
    box(g, 11.7, .68, .05, 0, .35, -4.69, '#81947c');
    const window = new THREE.Group(); window.name = 'tea-moon-window'; window.userData.window = true; window.position.set(.35, 2.14, -4.91); g.add(window);
    mesh(window, new THREE.CircleGeometry(1.28, 40), '#b4cebc', 0, 0, 0);
    // All hill vertices remain inside the round window; no projections through
    // the plaster and no lanterns hung in front of this view.
    for (const [x, y, r, h, colour] of [[-.45, -.2, .57, .78, '#6e9b86'], [.35, -.24, .62, 1.05, '#86aa92'], [.7, -.56, .4, .45, '#598976']]) {
      const hill = new THREE.ConeGeometry(r, h, 4); hill.rotateY(Math.PI / 4);
      const mountain = mesh(window, hill, colour, x, y, .025); mountain.scale.z = .08;
    }
    const rim = mesh(g, new THREE.TorusGeometry(1.34, .065, 7, 40), '#6a8366', .35, 2.14, -4.64);
    for (const dx of [-.6, 0, .6]) box(g, .04, Math.sqrt(1.29 ** 2 - dx ** 2) * 2, .045, .35 + dx, 2.14, -4.69, '#9da97b');
    box(g, 2.57, .04, .045, .35, 2.14, -4.69, '#9da97b');
    for (const z of [-4.55, -2.65, -.75, 1.15, 3.05]) {
      const h = z > 0 ? .65 : 2.5; post(g, -5.7, z, h, '#7d8860');
      if (z < 2) { box(g, .065, .08, 1.9, -5.7, h - .09, z + .95, '#82936b');
        for (let j = 0; j < 8; j++) box(g, .045, h - .28, .035, -5.7, (h - .28) / 2 + .13, z + .16 + j * .22, '#a1aa7b'); }
    }
    bamboo(g, 5.85, -3.7, 2.45); bamboo(g, -5.85, -4.25, 2.7);
    plaque(g, 3.65, 2.75, -4.68, 2.65, '#466f59');
  } else if (placeId === 'market') {
    const g = makeGroup('market-open-timber-pavilion');
    // An open market pavilion: no house walls or domestic windows. Low board
    // fencing, a green tiled rear roof and striped shop fronts make its shape.
    for (let i = 0; i < 23; i++) box(g, .44, 1.38, .09, -5.3 + i * .48, .69, -4.8, i % 3 ? '#987449' : '#b18b54');
    for (const y of [.2, 1.25]) box(g, 11.5, .1, .12, 0, y, -4.67, '#6d4e36');
    for (const x of [-5.5, -3.2, 3.2, 5.5]) post(g, x, -4.55, 3.16, '#855139');
    roof(g, 0, 3.15, -4.2, 11.9, 1.55, '#486f5b');
    box(g, 11.4, .19, .23, 0, 3.05, -3.43, '#734832');
    for (const x of [-4.4, 4.4]) hangingLantern(g, x, 2.45, -3.6, .56, '#c67842', 3.12);
    plaque(g, 0, 2.68, -4.58, 2.7, '#7f4d35');
    // Cropped side awning over the fruit crates. It ends at the fixture edge.
    for (let i = 0; i < 5; i++) {
      const cloth = box(g, .39, .045, 2.3, -4.9 + i * .41, 2.25, -.35, i % 2 ? '#e5c68e' : '#ae6b45'); cloth.rotation.z = -.07;
    }
    for (const z of [-1.4, .7]) post(g, -5.1, z, 2.3, '#8f6841');
  } else if (placeId === 'gate') {
    const g = makeGroup('wayfinding-stone-courtyard'); wall(g, 3.25, '#b3c1b9');
    // Large masonry blocks and an arched former city doorway make this a
    // stone waystation, with a miniature river map instead of a café backdrop.
    for (let row = 0; row < 5; row++) for (let i = 0; i < 12; i++) {
      const x = -5.4 + i * .96 + (row % 2) * .15;
      box(g, .9, .25, .035, x, .14 + row * .28, -4.71, (row + i) % 3 ? '#9aaaa3' : '#879a95');
    }
    const arch = new THREE.Shape(); arch.moveTo(-.8, 0); arch.lineTo(-.8, 1.3); arch.absarc(0, 1.3, .8, Math.PI, 0, true); arch.lineTo(.8, 0); arch.closePath();
    mesh(g, new THREE.ShapeGeometry(arch), '#59796e', -4.35, .12, -4.68);
    for (let i = 0; i < 11; i++) { const a = Math.PI * i / 10; const stone = box(g, .28, .28, .11, -4.35 + Math.cos(a) * .93, 1.42 + Math.sin(a) * .93, -4.6, '#d4d2b7'); stone.rotation.z = a; }
    for (const x of [-5.28, -3.42]) for (let j = 0; j < 5; j++) box(g, .25, .24, .11, x, .17 + j * .26, -4.6, '#c5c9b3');
    box(g, 4.5, 2.24, .1, -.25, 1.95, -4.63, '#657c70');
    box(g, 4.26, 2, .03, -.25, 1.95, -4.56, '#d0d3af');
    tube(g, [[-2.1, 1.25, -4.52], [-.9, 1.52, -4.52], [-.1, 2.25, -4.52], [1.65, 2.4, -4.52]], .11, '#6fa6a8');
    tube(g, [[-1.9, 2.55, -4.50], [-1, 2.2, -4.50], [.2, 1.45, -4.50], [1.4, 1.4, -4.50]], .035, '#a56d41');
    for (const [x, y] of [[-1.9, 2.55], [-1, 2.2], [.2, 1.45], [1.4, 1.4]]) {
      const ring = mesh(g, new THREE.TorusGeometry(.08, .022, 6, 12), '#f2e1a7', x, y, -4.47);
      box(g, .13, .12, .05, x, y + .2, -4.49, '#a17655');
    }
    roof(g, 3.85, 3.2, -4.35, 4.05, 1.3, '#54786c');
    for (const x of [2.5, 5.3]) post(g, x, -4.57, 3.25, '#5d7a70');
    plaque(g, 3.9, 2.66, -4.61, 2.25, '#496b66');
    for (const z of [-3.5, -1.7, .1, 1.9, 3.7]) {
      box(g, .22, .65, .22, -5.72, .325, z, '#849e98');
      if (z < 3) { box(g, .12, .1, 1.8, -5.72, .61, z + .9, '#b2bfa9'); box(g, .08, .07, 1.8, -5.72, .31, z + .9, '#90a59a'); }
    }
  } else {
    const g = makeGroup('lantern-artisan-workshop'); wall(g, 3.55, '#d0b8ab');
    box(g, 11.6, 1.05, .05, 0, .525, -4.7, '#795057');
    box(g, .18, 2.8, 5.3, -5.85, 1.4, -2.1, '#be9c91');
    for (const x of [-5.5, -2.6, 2.7, 5.5]) post(g, x, -4.57, 3.55, '#724b43');
    for (const y of [1.05, 3.4]) box(g, 11.6, .13, .24, 0, y, -4.55, '#755144');
    framedWindow(g, -4.15, 2.37, -4.69, 1.55, 1.55, true);
    // Lanterns hang only in the solid-wall bay to the right of the window.
    const row = [[-1.9, 2.53, .63, '#c8683e'], [-.45, 2.26, .8, '#d6b36b'], [1.2, 2.57, .65, '#a7493b'], [2.75, 2.33, .72, '#c88950']];
    for (const [x, y, scale, colour] of row) hangingLantern(g, x, y, -4.08, scale, colour, 3.48);
    // Paper swatches and bamboo lengths make the room a working craft space.
    for (let i = 0; i < 6; i++) {
      box(g, .34, .52, .025, 3.65 + (i % 3) * .46, 1.45 + Math.floor(i / 3) * .66, -4.65,
        ['#d9c286', '#b95a48', '#97a089'][i % 3]);
    }
    for (let i = 0; i < 7; i++) bar(g, [-5.67, .1, -3.8 + i * .11], [-5.67, 2.3 + i % 3 * .13, -3.8 + i * .11], .022, '#b4a06d');
    plaque(g, -.1, 3.14, -4.67, 2.7, '#825052');
  }
  architecture.userData.venueStyle = {
    hotpot: 'terracotta kitchen and chimney', cafe: 'moon window and bamboo screens',
    market: 'open timber market pavilion', gate: 'stone waystation and river map', culture: 'paper lantern workshop',
  }[placeId];
  // Adjacent thin floor trim should receive furniture shadows, not cast its
  // own sub-pixel shadows onto the plinth and produce a dotted edge seam.
  for (const child of architecture.children) if (child.isMesh && child.position.y < .06) child.castShadow = false;
  return { floor, architecture };
}

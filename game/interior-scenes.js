import * as THREE from "./vendor/three.module.js";
import { fillStorage, furnishTeaTable, addTeaCushions } from "./interior-furnishings.js?v=1.54";
import { getInterior } from "./interior-navigation.js?v=1.54";
import { createRoomArchitecture } from "./interior-architecture.js?v=1.54";

// Original procedural furnishings. Their occupied footprints come from the
// same fixtures used by navigation, so visible furniture and collision agree.
export function createInteriorScene(placeId) {
  const room = getInterior(placeId), root = new THREE.Group();
  root.name = `interior-${placeId}`;
  const materials = new Map(), steam = [], swaying = [];
  const mat = (colour, options = {}) => {
    const key = colour + JSON.stringify(options);
    if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color: colour, roughness: .86, ...options }));
    return materials.get(key);
  };
  function mesh(parent, geometry, colour, x, y, z, options = {}) {
    const object = new THREE.Mesh(geometry, mat(colour, options));
    object.position.set(x, y, z); object.castShadow = true; object.receiveShadow = true; parent.add(object); return object;
  }
  const box = (p, w, h, d, x, y, z, c) => mesh(p, new THREE.BoxGeometry(w, h, d), c, x, y, z);
  const cylinder = (p, r, h, x, y, z, c, bottom = r, sides = 16) =>
    mesh(p, new THREE.CylinderGeometry(r, bottom, h, sides), c, x, y, z);
  function ball(p, x, y, z, sx, sy, sz, c, options) {
    const object = mesh(p, new THREE.SphereGeometry(1, 16, 12), c, x, y, z, options);
    object.scale.set(sx, sy, sz); return object;
  }
  function tube(p, points, radius, c) {
    return mesh(p, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(q => new THREE.Vector3(...q))),
      18, radius, 6, false), c, 0, 0, 0);
  }
  function potSteam(p, x, y, z, spread = .3) {
    for (let i = 0; i < 5; i++) {
      const puff = ball(p, x, y, z, .055, .12, .055, "#fff5da", { transparent: true, opacity: .36, depthWrite: false });
      puff.material = puff.material.clone();
      steam.push({ object: puff, x, y, z, spread, phase: i / 5 });
    }
  }
  function lantern(p, x, y, z, scale = 1, colour = "#bf563b") {
    const group = new THREE.Group(); group.position.set(x, y, z); group.scale.setScalar(scale); p.add(group);
    ball(group, 0, 0, 0, .34, .43, .34, colour, { emissive: "#ca6835", emissiveIntensity: .25 });
    for (let i = 0; i < 8; i++) {
      const angle = i / 8 * Math.PI * 2;
      tube(group, [[Math.cos(angle) * .17, .38, Math.sin(angle) * .17],
        [Math.cos(angle) * .35, 0, Math.sin(angle) * .35],
        [Math.cos(angle) * .17, -.38, Math.sin(angle) * .17]], .012, "#edc77e");
    }
    cylinder(group, .18, .055, 0, .4, 0, "#dcaf63"); cylinder(group, .18, .055, 0, -.4, 0, "#dcaf63");
    cylinder(group, .015, .23, 0, -.53, 0, "#a94a32");
    swaying.push(group); return group;
  }
  function cup(p, x, y, z, colour = "#f4e7c7") {
    cylinder(p, .1, .14, x, y + .07, z, colour, .075);
    cylinder(p, .087, .008, x, y + .145, z, "#9a764c");
    const handle = mesh(p, new THREE.TorusGeometry(.057, .012, 6, 14), colour, x + .11, y + .08, z);
    handle.rotation.y = Math.PI / 2;
  }
  function teapot(p, x, y, z) {
    ball(p, x, y + .18, z, .25, .2, .23, "#6a947c");
    cylinder(p, .15, .045, x, y + .36, z, "#466d58");
    ball(p, x, y + .405, z, .045, .04, .045, "#d6b879");
    tube(p, [[x + .18, y + .1, z], [x + .32, y + .2, z], [x + .4, y + .28, z]], .055, "#6a947c");
    tube(p, [[x - .18, y + .28, z], [x - .4, y + .2, z], [x - .19, y + .02, z]], .035, "#466d58");
  }
  function plate(p, x, y, z, vegetable = true) {
    cylinder(p, .24, .035, x, y, z, "#f4e8ce");
    for (let i = 0; i < 4; i++) {
      const a = i * 2.4;
      if (vegetable) ball(p, x + Math.cos(a) * .1, y + .055, z + Math.sin(a) * .1, .085, .065, .075, i % 2 ? "#8dad69" : "#638c54");
      else box(p, .12, .08, .12, x + Math.cos(a) * .1, y + .055, z + Math.sin(a) * .1, "#f1dba5");
    }
  }
  function chopsticks(p, x, y, z, angle = -.15) {
    for (const dx of [-.035, .035]) { const stick = box(p, .027, .027, .52, x + dx, y, z, '#654737'); stick.rotation.y = angle; }
  }
  function basket(p, x, y, z, radius = .3, height = .35) {
    cylinder(p, radius, height, x, y + height / 2, z, '#aa8653', radius * .74, 12);
    for (let i = 0; i < 5; i++) {
      const ring = mesh(p, new THREE.TorusGeometry(radius * (.78 + i * .055), .018, 5, 16), '#d7b77a', x, y + .04 + i * height / 5, z); ring.rotation.x = Math.PI / 2;
    }
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5;
      tube(p, [[x + Math.cos(a) * radius * .76, y + .02, z + Math.sin(a) * radius * .76],
        [x + Math.cos(a) * radius, y + height, z + Math.sin(a) * radius]], .012, '#8e6d43');
    }
    cylinder(p, radius * .88, .012, x, y + height, z, '#796745', radius * .88, 12);
  }
  function paperRoll(p, x, y, z, colour = '#deca97', length = .6, radius = .1) {
    const roll = cylinder(p, radius, length, x, y, z, colour, radius, 12); roll.rotation.x = Math.PI / 2;
    const core = mesh(p, new THREE.TorusGeometry(radius * .65, .012, 5, 14), '#9a7b50', x, y, z + length / 2 + .002);
    return roll;
  }
  function fan(p, x, y, z, colour, scale = 1) {
    const group = new THREE.Group(); group.position.set(x, y, z); group.scale.setScalar(scale); p.add(group);
    const shape = new THREE.Shape(); shape.moveTo(0, 0);
    for (let i = 0; i <= 16; i++) { const a = Math.PI * (.16 + .68 * i / 16); shape.lineTo(Math.cos(a) * .9, Math.sin(a) * .9); }
    shape.closePath(); mesh(group, new THREE.ShapeGeometry(shape), colour, 0, 0, 0, { side: THREE.DoubleSide });
    for (let i = 0; i < 9; i++) { const a = Math.PI * (.16 + .68 * i / 8);
      tube(group, [[0, -.12, .015], [Math.cos(a) * .44, Math.sin(a) * .44, .015],
        [Math.cos(a) * .89, Math.sin(a) * .89, .015]], .009, "#a7834b"); }
    tube(group, [[-.55, .4, .025], [-.3, .57, .025], [.15, .52, .025], [.52, .67, .025]], .025, '#7f9474');
    box(group, .035, .25, .035, 0, -.08, .03, '#7e5d3c');
  }
  function counter(g, f) {
    const base = placeId === 'cafe' ? '#6c8264' : placeId === 'gate' ? '#617f78' : '#9a714c';
    const top = placeId === 'cafe' ? '#c2b58c' : placeId === 'gate' ? '#aebaa4' : '#d4b681';
    box(g, f.w, f.h - .1, f.d, 0, (f.h - .1) / 2, 0, base);
    box(g, f.w + .02, .13, f.d + .02, 0, f.h, 0, top);
    for (let i = 0; i < 10; i++) box(g, .035, f.h * .65, .02, -f.w * .45 + i * f.w * .1, f.h * .43, f.d / 2 + .01, placeId === 'cafe' ? '#acb08a' : '#74583e');
    box(g, f.w - .14, .045, .035, 0, .19, f.d / 2 + .02, top);
  }

  const { floor, architecture } = createRoomArchitecture(root, room, placeId, { mesh, box, cylinder, ball, tube, lantern });

  const furnishingTools = {mesh, box, cylinder, ball, tube, teapot, cup, paperRoll, potSteam};
  if (room.seats) addTeaCushions(root, room.seats, furnishingTools);

  for (const f of room.fixtures) {
    const g = new THREE.Group(); g.position.set(f.x, 0, f.z); g.name = `furniture-${f.kind}`;
    g.userData.fixture = f; root.add(g);
    if (f.kind === 'tea-table') furnishTeaTable(g, f, furnishingTools);
    else if (["hotpot", "dining"].includes(f.kind)) {
      const r = f.kind === "hotpot" ? .98 : f.w * .37;
      cylinder(g, r, .14, 0, f.h, 0, "#a55b3c");
      cylinder(g, .16, f.h, 0, f.h / 2, 0, "#74563d");
      const stoolR = f.w * .41;
      for (const [x, z] of [[-stoolR, 0], [stoolR, 0]]) {
        cylinder(g, .22, .1, x, .45, z, "#af7650");
        cylinder(g, .09, .4, x, .2, z, "#74563d");
      }
      if (f.kind === "hotpot") {
        // A woven runner, place settings and two broths make the meal legible
        // at the game camera rather than a bare disc with a tiny red dot.
        box(g, 1.72, .017, .48, 0, f.h + .08, 0, '#ba8b62');
        for (const x of [-.72, .72]) {
          const bowl = cylinder(g, .15, .14, x, f.h + .17, .33, '#e8d5ad', .09);
          cylinder(g, .12, .012, x, f.h + .25, .33, '#c19b67'); chopsticks(g, x, f.h + .11, -.35, .2);
        }
        cylinder(g, .47, .2, 0, f.h + .16, 0, "#bd8a4b");
        cylinder(g, .41, .025, 0, f.h + .27, 0, "#b84e31");
        const mild = new THREE.Shape(); mild.moveTo(0, 0); mild.absarc(0, 0, .4, 0, Math.PI, false); mild.lineTo(0, 0);
        const broth = mesh(g, new THREE.ShapeGeometry(mild), '#deb96f', 0, f.h + .285, 0); broth.rotation.x = -Math.PI / 2;
        tube(g, [[-.39, f.h + .29, 0], [-.16, f.h + .29, -.16], [.16, f.h + .29, .16], [.39, f.h + .29, 0]], .025, "#e7bd78");
        for (const x of [-.53, .53]) { const handle = mesh(g, new THREE.TorusGeometry(.115, .032, 6, 12), "#bd8a4b", x, f.h + .17, 0); handle.rotation.x = Math.PI / 2; }
        for (let i = 0; i < 6; i++) { const a = i * 2.4; box(g, .07, .025, .13, Math.sin(a) * .25, f.h + .29, Math.cos(a) * .25, i % 2 ? "#e5c77f" : "#617d42"); }
        plate(g, -.58, f.h + .09, .48); plate(g, .55, f.h + .09, -.45, false);
        cup(g, .65, f.h + .08, .32); potSteam(g, 0, f.h + .34, 0, .3);
      } else {
        box(g, .45, .015, 1.18, 0, f.h + .08, 0, '#bd7c55');
        for (const x of [-.35, .35]) { plate(g, x, f.h + .1, 0); chopsticks(g, x, f.h + .1, .28); }
        cup(g, 0, f.h + .09, -.3);
      }
    } else if (["pantry", "tea-cabinet", "paper-bench"].includes(f.kind)) fillStorage(g, f, furnishingTools);
    else if (["kitchen", "tea-counter", "market-counter", "route-desk"].includes(f.kind)) {
      counter(g, f);
      if (f.kind === "tea-counter") {
        box(g, 1.6, .04, .75, -.6, f.h + .09, .05, "#6c5740");
        teapot(g, -.85, f.h + .12, -.1);
        for (const x of [-.2, .12, .44]) cup(g, x, f.h + .12, .2);
        potSteam(g, -.85, f.h + .57, -.1, .14);
        // A dark drinking-water flask and a pitcher stand on the serving slab.
        const top = f.h + .065;
        cylinder(g,.18,.42,1.85,top+.21,-.12,'#698b78',.15);
        cylinder(g,.115,.10,1.85,top+.47,-.12,'#688776',.18);
        cylinder(g,.12,.048,1.85,top+.544,-.12,'#bf9968');
        cylinder(g,.17,.27,1.25,top+.135,.10,'#b57754',.13);
        cylinder(g,.135,.01,1.25,top+.273,.10,'#775740');
        tube(g,[[1.39,top+.23,.10],[1.50,top+.24,.10],[1.49,top+.12,.10],[1.39,top+.09,.10]],.025,'#97694a');
        for (let i = 0; i < 9; i++) box(g, .035, .015, .67, -1.3 + i * .12, f.h + .13, .05, '#a18659');
        basket(g, -1.95, f.h + .09, -.1, .26, .18);
        for (let i = 0; i < 7; i++) ball(g, -2.08 + (i % 3) * .11, f.h + .3, -.21 + Math.floor(i / 3) * .1, .055, .018, .025, '#788c59');
      } else if (f.kind === "market-counter") {
        for (const x of [-f.w / 2 + .1, f.w / 2 - .1]) box(g, .1, 2.74, .1, x, 1.37, -.4, "#936a42");
        // Retracted cloth awning leaves the seller and fans visible below it.
        for (let i = 0; i < 10; i++) {
          const colour = i % 2 ? '#ddbd85' : '#aa6144';
          const cloth = box(g, .61, .035, .74, -2.78 + i * .62, 2.7, -.2, colour); cloth.rotation.x = .16;
          box(g, .61, .17, .035, -2.78 + i * .62, 2.54, .16, colour);
        }
        fan(g, -.55, f.h + .09, .05, "#e7c890", .9); fan(g, 1, f.h + .09, -.2, "#a0b18e", .75);
        fan(g, -1.85, f.h + .09, -.18, '#cc967a', .65);
        box(g, .7, .07, .46, 2.15, f.h + .12, .1, "#73533a");
        for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) ball(g, 1.9 + i * .12, f.h + .18, -.04 + j * .11, .04, .04, .04, "#dfb572");
      } else if (f.kind === "kitchen") {
        for (const x of [-1.8, -.35]) {
          cylinder(g, .45, .08, x, f.h + .1, -.05, '#4d554b');
          cylinder(g, .37, .35, x, f.h + .3, -.05, '#b38a52');
          cylinder(g, .32, .03, x, f.h + .49, -.05, '#e7ca8a');
          for (const dx of [-.43, .43]) { const handle = mesh(g, new THREE.TorusGeometry(.09, .023, 5, 10), '#795539', x + dx, f.h + .34, -.05); handle.rotation.y = Math.PI / 2; }
          potSteam(g, x, f.h + .55, -.05, .15);
        }
        box(g, 1.05, .045, .68, 1.6, f.h + .09, 0, '#a47a4b');
        plate(g, 1.6, f.h + .14, 0);
        for (const x of [2.2, 2.45]) cylinder(g, .09, .23, x, f.h + .21, -.2, '#816d4e');
        box(g, .35, .17, .04, 1.23, f.h + .2, .18, '#b7b9a2'); box(g, .18, .045, .04, .98, f.h + .23, .18, '#624d38');
      } else {
        box(g, .12, 1.5, .12, 0, f.h + .75, 0, "#8a6d46");
        const arrow = new THREE.Shape(); arrow.moveTo(-.6, -.12); arrow.lineTo(.2, -.12); arrow.lineTo(.2, -.26); arrow.lineTo(.65, 0); arrow.lineTo(.2, .26); arrow.lineTo(.2, .12); arrow.lineTo(-.6, .12); arrow.closePath();
        for (const [y, rotation] of [[f.h + .6, 0], [f.h + 1.1, Math.PI]]) {
          const sign = mesh(g, new THREE.ExtrudeGeometry(arrow, { depth: .05, bevelEnabled: false }), "#e2bb75", 0, y, .12); sign.rotation.z = rotation;
        }
      }
    } else if (f.kind === "bench") {
      box(g, f.w, .12, f.d, 0, f.h, 0, "#956d49");
      for (const x of [-f.w * .34, f.w * .34]) for (const z of [-f.d * .33, f.d * .33]) box(g, .1, f.h, .1, x, f.h / 2, z, "#76573e");
      box(g, f.w * .85, .07, f.d * .8, 0, f.h + .1, 0, placeId === "culture" ? "#b48b85" : "#9fa87d");
    } else if (f.kind === "fruit" || f.kind === "baskets" || f.kind === "fabric") {
      box(g, f.w, f.h, f.d, 0, f.h / 2, 0, "#a47c4d");
      for (let i = 0; i < 6; i++) box(g, f.w + .02, .035, .025, 0, .1 + i * f.h / 6, f.d / 2 + .02, "#dbc18a");
      if (f.kind === "fruit") for (let i = 0; i < 15; i++) ball(g, -.6 + (i % 4) * .39, f.h + .09, -.65 + Math.floor(i / 4) * .4, .14, .15, .14, i % 3 ? "#ce8050" : "#a3b16b");
      else if (f.kind === "fabric") for (let i = 0; i < 5; i++) { const roll = cylinder(g, .13, .8, -.55 + i * .28, f.h + .15, 0, ["#a67779", "#6b9689", "#d4b871"][i % 3]); roll.rotation.x = Math.PI / 2; }
      else {
        basket(g, -.38, f.h + .02, -.2, .32, .42); basket(g, .4, f.h + .02, .28, .3, .33);
        fan(g, -.3, f.h + .42, -.15, "#be8b73", .55);
        for (let i = 0; i < 5; i++) paperRoll(g, .25 + (i % 2) * .22, f.h + .41 + Math.floor(i / 2) * .1, .28, '#d5c99d', .45, .07);
      }
    } else if (f.kind === "map-table") {
      counter(g, f); box(g, f.w * .93, .035, f.d * .87, 0, f.h + .09, 0, "#9fbbaa");
      tube(g, [[-1.3, f.h + .13, .6], [-.5, f.h + .13, .25], [.1, f.h + .13, -.45], [1.3, f.h + .13, -.4]], .065, "#75aebe");
      tube(g, [[-1.3, f.h + .15, -.5], [-.65, f.h + .15, -.2], [.15, f.h + .15, .6], [1.2, f.h + .15, .45]], .025, "#e9c37c");
      for (let i = 0; i < 4; i++) { const x = -.95 + i * .62, z = i % 2 ? -.65 : .45;
        box(g, .28, .24, .24, x, f.h + .23, z, "#d6a576");
        mesh(g, new THREE.ConeGeometry(.27, .18, 4), "#4a776a", x, f.h + .43, z).rotation.y = Math.PI / 4; }
      for (let i = 0; i < 4; i++) {
        const mountain = mesh(g, new THREE.ConeGeometry(.2, .3 + i % 2 * .18, 5), i % 2 ? '#8c9f7c' : '#6c8d76', -.95 + i * .5, f.h + .28, -.75);
      }
      tube(g, [[-.35, f.h + .16, -.15], [-.2, f.h + .34, .05], [.05, f.h + .16, .2]], .03, '#dec28b');
      for (const [x, z] of [[-.8, .15], [.5, .5]]) { cylinder(g, .018, .23, x, f.h + .25, z, '#965b3d'); ball(g, x, f.h + .39, z, .06, .06, .06, '#bd7751'); }
    } else if (f.kind === "lantern-display") {
      box(g, 2.45, .12, 1.9, 0, f.h, 0, '#b79266');
      for (const x of [-.97, .97]) for (const z of [-.7, .7]) box(g, .14, f.h, .14, x, f.h / 2, z, '#755343');
      for (const x of [-1.1, 1.1]) box(g, .1, 2.9, .12, x, 1.45, -.65, "#795741");
      box(g, 2.5, .12, .16, 0, 2.94, -.65, "#795741");
      cylinder(g, .012, .45, 0, 2.7, -.65, "#d3b77c");
      lantern(g, 0, 1.95, -.65, 1.22);
      const glow = new THREE.PointLight("#ffc47d", 1.2, 5, 2); glow.position.set(0, 1.9, -.65); g.add(glow);
      // An unfinished frame and paper pieces show how a lantern is made.
      for (const y of [.13, .55]) {
        const ring = mesh(g, new THREE.TorusGeometry(.29, .018, 5, 12), '#d4b477', -.65, f.h + y, .28); ring.rotation.x = Math.PI / 2;
      }
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4;
        tube(g, [[-.65 + Math.cos(a) * .29, f.h + .13, .28 + Math.sin(a) * .29],
          [-.65 + Math.cos(a) * .36, f.h + .34, .28 + Math.sin(a) * .36],
          [-.65 + Math.cos(a) * .29, f.h + .55, .28 + Math.sin(a) * .29]], .013, '#d4b477');
      }
      for (const [x, z, colour] of [[.5, .4, '#c77a59'], [.65, .25, '#ead69f']]) {
        const sheet = box(g, .53, .012, .42, x, f.h + .08, z, colour); sheet.rotation.y = -.2;
      }
      cylinder(g, .09, .15, .85, f.h + .15, -.2, '#815653');
      tube(g, [[.65, f.h + .1, .55], [.95, f.h + .15, .1]], .016, '#705540');
    } else if (f.kind === "exhibit") {
      box(g, f.w, f.h, f.d, 0, f.h / 2, 0, "#94765a");
      cylinder(g, .5, .27, 0, f.h + .18, 0, "#e4d8bb", .3);
      for (const x of [.2, .32]) { const stick = box(g, .035, .035, 1.1, x, f.h + .35, 0, "#936641"); stick.rotation.y = -.4; }
    } else if (f.kind === "luggage") {
      box(g, .8, .7, .65, -.35, .36, 0, "#b98e5d"); box(g, .8, .44, .65, .45, .23, .1, "#66877b");
      for (const x of [-.62, -.08]) box(g, .06, .72, .68, x, .36, 0, "#745b41");
    }
  }
  // Hang station labels over the serving edge, away from the moon window and display lantern.
  const stationAnchor = new THREE.Vector3(room.station.x, 1.9, room.station.z - .6);
  if (placeId === "cafe") stationAnchor.set(-.75, 1.2, -2.4);
  if (placeId === "culture") stationAnchor.set(-1.05, 1.45, 1.0);
  return {
    root, floor, room, architecture, stationAnchor,
    exitAnchor: new THREE.Vector3(0, 1.05, 4.15),
    animate(time, reducedMotion = false) {
      for (const item of steam) {
        const phase = reducedMotion ? .45 : (time * .32 + item.phase) % 1;
        item.object.position.set(item.x + Math.sin(phase * 6 + item.phase) * item.spread, item.y + phase * .85, item.z + Math.cos(phase * 5) * item.spread * .4);
        item.object.material.opacity = reducedMotion ? .2 : Math.sin(phase * Math.PI) * .3;
      }
      for (const [i, object] of swaying.entries()) object.rotation.z = reducedMotion ? 0 : Math.sin(time * .7 + i) * .025;
    },
  };
}

import * as THREE from "./vendor/three.module.js";

export function fillStorage(g, f, kit) {
  const { box, cylinder, ball, tube, mesh, teapot, paperRoll } = kit;
  const { w, d, h } = f;
  const levels = [];
  function board(y, width, depth, x, colour) {
    box(g, width, .075, depth, x, y - .0375, 0, colour);
    levels.push(y);
  }
  function stock(label, tier, x, z, draw) {
    const item = new THREE.Group();
    item.position.set(x, levels[tier], z);
    item.name = label;
    item.userData.stockTier = tier;
    g.add(item);
    draw(item);
    return item;
  }
  const upright = (x, z, colour, height = h) => box(g, .075, height, .075, x, height / 2, z, colour);
  function bowl(parent, y, radius, colour, inside) {
    const points = [[0,0],[.44,0],[.56,.10],[.77,.22],[1,.50],[.97,.57],[.90,.53],[.73,.29],[.44,.16],[0,.16]];
    const profile = points.map(([r, height]) => new THREE.Vector2(r * radius, height * radius));
    mesh(parent, new THREE.LatheGeometry(profile, 20), colour, 0, y, 0);
    if (inside) cylinder(parent, radius * .85, .013, 0, y + radius * .41, 0, inside);
  }
  function crock(p, colour, height, radius, lid) {
    cylinder(p, radius * .85, height * .17, 0, height * .085, 0, colour, radius * .68);
    cylinder(p, radius, height * .53, 0, height * .435, 0, colour, radius * .85);
    cylinder(p, radius * .65, height * .25, 0, height * .825, 0, colour, radius);
    cylinder(p, radius * .75, height * .05, 0, height * .975, 0, lid);
    ball(p, 0, height * 1.04, 0, .055, .04, .055, lid);
  }
  if (f.kind === 'pantry') {
    // A cook's open pot stand. Shallow rails keep every shelf in view.
    for (const x of [-w / 2 + .06, w / 2 - .06]) for (const z of [-d / 2 + .06, d / 2 - .06]) upright(x, z, '#794e39');
    for (const y of [.16, .84, h]) board(y, w, d, 0, '#9e6946');
    for (const y of [.33,1.03]) box(g, w, .12, .05, 0, y, -.44, '#905d40');
    for (const [i, colour] of ['#815043', '#b97c4e', '#626f69'].entries()) {
      stock('sauce-crock', 0, (i - 1) * .79, .15, p => crock(p, colour, .49, .28, '#5b493a'));
    }
    for (const x of [-.83,-.04]) stock('stacked-rice-bowls', 1, x, .10, p => {
      for (let j = 0; j < 3; j++) bowl(p, j * .075, .31, j % 2 ? '#f2dfba' : '#8ca79b');
    });
    stock('chopstick-pot', 1, .84, .12, p => {
      cylinder(p, .19, .30, 0, .15, 0, '#984f38', .15);
      for (let i = 0; i < 7; i++) {
        const x = (i % 3 - 1) * .065, z = (Math.floor(i / 3) - 1) * .061;
        const stick = cylinder(p, .014, .29 + i % 2 * .05, x, .39, z, '#6a4937', .012, 6);
        stick.rotation.z = -x * 1.7;
      }
    });
    stock('chilli-bowl', 2, -.73, .03, p => {
      bowl(p, 0, .42, '#af865b', '#99463b');
      for (let i = 0; i < 6; i++) {
        const x = -.18 + i % 3 * .17, z = -.13 + Math.floor(i / 3) * .21;
        tube(p, [[x-.08,.16,z],[x,.20,z+.035],[x+.10,.24,z-.04]], .031, i % 2 ? '#b53c30' : '#d46137');
      }
    });
    stock('stock-pot', 2, .60, .02, p => {
      crock(p, '#655955', .52, .38, '#b3814e');
      for (const x of [-.39,.39]) tube(p, [[x*.87,.25,0],[x*1.17,.36,0],[x*.89,.39,0]], .031, '#6c503b');
    });
  } else if (f.kind === 'tea-cabinet') {
    // Shallow stepped tea display with a tall rear rail, lower side bay and contrasting joinery.
    const dark = '#594531', teak = '#8e6e48';
    for (const x of [-w / 2 + .05, w / 2 - .05]) for (const z of [-d / 2 + .06,d / 2 - .06]) upright(x,z,dark,x < 0 ? h : 1.34);
    for (const z of [-.36,.36]) upright(.32, z, dark);
    board(.18, w, d, 0, teak);
    board(.75, w, d, 0, teak);
    board(1.34, w, d, 0, teak);
    board(h, w / 2 + .40, d, -.51, teak);
    box(g, 1.74, .08, .04, -.52, h + .07, -.40, dark);
    for (const [i, colour] of ['#627968','#aa8155','#a35f4e'].entries()) {
      stock('lidded-tea-canister', 0, -.96 + i * .53, .14, p => {
        cylinder(p, .21, .36, 0, .18, 0, colour, .20, 20);
        cylinder(p, .22, .054, 0, .38, 0, '#c6a873');
        box(p, .15, .18, .012, 0, .21, .202, '#e4d4a7');
        const leaf = ball(p, .008, .21, .216, .031, .057, .008, '#647554'); leaf.rotation.z = -.47;
      });
    }
    stock('tea-brick-parcels', 0, .84, .11, p => {
      for (let j=0;j<2;j++) {
        box(p,.61,.14,.41,0,.07+j*.14,0,'#c1a278');
        box(p,.08,.148,.42,.08,.07+j*.14,0,'#87774b');
      }
    });
    for (const [i, colour] of ['#9ab2a5','#ded9c2','#b78266'].entries()) stock('covered-gaiwan', 1, -.94+i*.58, .12, p => {
      bowl(p,0,.23,colour); bowl(p,.085,.198,colour);
      cylinder(p,.112,.06,0,.213,0,colour,.15); ball(p,0,.255,0,.042,.034,.042,'#bc9d68');
    });
    stock('water-flask', 1, .9, .10, p => crock(p,'#668987',.47,.20,'#d1b890'));
    stock('tea-tin', 2, -.98, .07, p => crock(p,'#8b9465',.42,.23,'#c4a36a'));
    stock('tea-caddy', 2, -.28, .07, p => crock(p,'#c98653',.36,.19,'#97633f'));
    stock('tea-pot', 2, .89, .03, p => { teapot(p, 0, .022, 0); });
    stock('tea-tray', 3, -.52, 0, p => {
      box(p,1.34,.065,.65,0,.0325,0,'#665138');
      for (const x of [-.34,0,.34]) { const q = new THREE.Group(); q.position.x=x; p.add(q); bowl(q,.065,.125,'#d6ddbc','#947b4a'); }
    });
  } else {
    // Flat files, a roll pigeonhole and a brush jar make a working lantern-maker's bench.
    box(g,w-.10,.65,d-.08,0,.34,0,'#825e4c');
    for (let i=0;i<3;i++) {
      box(g,w-.18,.18,.035,0,.16+i*.20,d/2-.02,'#aa8261');
      for (const x of [-.62,.62]) box(g,.13,.04,.045,x,.16+i*.20,d/2+.003,'#765b40');
    }
    for (const x of [-w/2+.05,w/2-.05]) for (const z of [-d/2+.07,d/2-.07]) upright(x,z,'#725744');
    board(.73,w,d,0,'#b48c65');
    board(h,w,d,0,'#ac805b');
    stock('rolled-lantern-paper',0,-.68,.16,p => {
      for (const [x,y,c] of [[-.25,.13,'#c5866d'],[.02,.13,'#e0bd85'],[.28,.13,'#a0a68b'],[-.12,.35,'#b96c5a'],[.15,.35,'#bfaa75']])
        paperRoll(p,x,y,0,c,.70,.13);
    });
    stock('silk-folds',0,.55,.15,p => {
      for (let i=0;i<4;i++) box(p,.85-i*.04,.08,.55-i*.02,0,.04+.08*i,0,['#a86055','#d4a567','#bd8577','#dcc28e'][i]);
    });
    stock('bamboo-ribs',1,-.81,0,p => {
      cylinder(p,.21,.36,0,.18,0,'#947047',.18);
      for (let i=0;i<8;i++) {
        const x=(i%4-1.5)*.06,z=(Math.floor(i/4)-.5)*.13;
        const rib=cylinder(p,.018,.58+i%3*.09,x,.47,z,'#c8aa6a',.01,6); rib.rotation.z=-x*1.9;
      }
    });
    stock('paste-pot',1,-.02,.14,p => crock(p,'#9aaca2',.31,.20,'#7b8d78'));
    stock('silk-cord-spools',1,.77,.04,p => {
      for (const [x, z, c] of [[-.16,0,'#af6655'],[.16,.12,'#d7ae5c']]) {
        cylinder(p,.127,.30,x,.15,z,'#947554');
        cylinder(p,.167,.22,x,.15,z,c);
      }
    });
  }
}

export function furnishTeaTable(g, f, kit) {
  const {box, teapot, cup, potSteam} = kit;
  const edge = f.h + .065;
  box(g, f.w, .13, f.d, 0, f.h, 0, '#865e42');
  for (const x of [-1,1]) for (const z of [-1,1]) {
    box(g,.09,f.h-.065,.09,x*(f.w/2-.14),(f.h-.065)/2,z*(f.d/2-.14),'#684b37');
  }
  box(g,f.w-.22,.12,.07,0,f.h-.108,f.d/2-.15,'#75523b');
  box(g,1.08,.045,.61,-.19,edge+.0225,0,'#aa8652');
  for (let i=0;i<9;i++) box(g,.035,.012,.52,-.65+i*.116,edge+.051,0,'#d0ad70');
  teapot(g,-.26,edge+.075,0);
  for (const z of [-.23,.23]) cup(g,.57,edge,z,'#e0dfcb');
  potSteam(g,-.26,edge+.55,0,.10);
}

export function addTeaCushions(root, seats, kit) {
  const {mesh, tube, ball} = kit;
  // The profile has a broad edge, a shallow central hollow, and an upholstered seam.
  const profile = [[0,.014],[.29,.014],[.395,.038],[.42,.096],[.396,.155],[.32,.183],[.15,.172],[0,.146]]
    .map(([r,y])=>new THREE.Vector2(r,y));
  const upholstery = new THREE.LatheGeometry(profile,24);
  const seam = new THREE.TorusGeometry(.416,.012,5,40);
  for (const [i,seat] of seats.entries()) {
    const pad = new THREE.Group();
    pad.name='tea-cushion'; pad.userData.seat=seat;
    pad.position.set(seat.x,0,seat.z); pad.rotation.y=seat.facing;
    const dark=i % 2 ? '#697f70' : '#ad735b';
    const piping=i % 2 ? '#b4ae82' : '#d1a477';
    mesh(pad,upholstery,dark,0,0,0);
    mesh(pad,seam,piping,0,.09,0).rotation.x=Math.PI/2;
    for (let j=0;j<4;j++) {
      const angle=Math.PI*.25+j*Math.PI*.5;
      const x=Math.cos(angle)*.16,z=Math.sin(angle)*.16;
      const dot=ball(pad,x,.168,z,.026,.009,.026,piping); dot.castShadow=false;
    }
    const tie=tube(pad,[[0,.085,-.405],[.025,.06,-.44],[.085,.027,-.46]],.012,piping);
    tie.castShadow=false;
    root.add(pad);
  }
}

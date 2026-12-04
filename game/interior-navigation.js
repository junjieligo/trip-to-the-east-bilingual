import { WALK_SPEED } from "./navigation.js?v=1.16";

export const INTERIOR_WALK_SPEED = WALK_SPEED;
export const INTERIOR_RADIUS = 0.27;
const bounds = Object.freeze({ minX: -5.5, maxX: 5.5, minZ: -4.5, maxZ: 4.5 });
const fixture = (kind, x, z, w, d, h = 1) => Object.freeze({ kind, x, z, w, d, h });
const room = value => Object.freeze({ ...value, bounds,
  entrance: Object.freeze({ x: 0, z: 3.7 }), exit: Object.freeze({ x: 0, z: 4.15 }),
  station: Object.freeze(value.station), residentPosition: Object.freeze(value.residentPosition), fixtures: Object.freeze(value.fixtures),
});
export const INTERIORS = Object.freeze({
  hotpot: room({ name: "洪崖火锅", english: "Hongya Hot Pot", action: "Order a meal", stationName: "Your table",
    background: "#f5decf",
    floor: "#b78962", wall: "#e5c8a4", accent: "#ad4e35", station: { x: 0, z: 1.5 }, residentPosition: { x: 2.55, z: -2.5 },
    fixtures: [fixture("hotpot", 0, -.6, 2.5, 2.5, .92), fixture("dining", -3.7, 1.5, 1.8, 1.8, .8),
      fixture("dining", 3.7, 1.5, 1.8, 1.8, .8), fixture("kitchen", 0, -3.8, 5.7, 1.2, 1.05),
      fixture("pantry", -4.35, -3.45, 2.65, .98, 1.65)] }),
  cafe: room({ name: "云上茶馆", english: "Cloud Tea Café", action: "Order a drink", stationName: "Tea counter",
    background: "#ddebd7",
    seats: Object.freeze([[-3.28, .9, Math.PI], [-2.2, .9, Math.PI], [-2.75, -1.40, 0],
      [3.65, .28, 0], [3.65, 2.62, Math.PI]].map(([x, z, facing]) => Object.freeze({x, z, facing}))),
    floor: "#d3bc8f", wall: "#dbe3cd", accent: "#557d62", station: { x: 1.8, z: -2.05 }, residentPosition: { x: 3.9, z: -1.95 },
    fixtures: [fixture("tea-counter", 1.8, -3.4, 5, 1.25, 1.05), fixture("tea-table", -2.75, -.25, 2.35, 1.1, .46),
      fixture("tea-table", 3.65, 1.45, 1.95, 1.1, .46), fixture("tea-cabinet", -4.05, -3.6, 2.85, .87, 1.9)] }),
  market: room({ name: "山城集市", english: "Riverside Market", action: "Buy a souvenir", stationName: "Fan stall",
    background: "#f4e8bd",
    floor: "#bba784", wall: "#e7d6ad", accent: "#b86d46", station: { x: 0, z: -2.15 }, residentPosition: { x: 2.5, z: -2.15 },
    fixtures: [fixture("market-counter", 0, -3.6, 6.2, 1.3, 1.05), fixture("fruit", -4.1, -.3, 1.8, 2.1, .85),
      fixture("baskets", 4.2, .4, 1.7, 2, .75), fixture("fabric", -3.8, 2.7, 1.7, 1.2, .65)] }),
  gate: room({ name: "山城漫游", english: "Mountain City Routes", action: "Find your way", stationName: "City map",
    background: "#d8e9ed",
    floor: "#aab6b4", wall: "#d8e5dc", accent: "#4b7477", station: { x: 0, z: 1.5 }, residentPosition: { x: 2.6, z: -.8 },
    fixtures: [fixture("map-table", 0, -.5, 3.4, 2.3, .9), fixture("bench", -4.5, -.3, 1.1, 3.1, .6),
      fixture("route-desk", 3.7, -3.2, 2.5, 1.3, 1.05), fixture("luggage", 4.1, 2.5, 1.8, 1.3, .75)] }),
  culture: room({ name: "山城故事", english: "Chongqing Stories", action: "Explore the story", stationName: "Lantern display",
    background: "#efdee6",
    floor: "#aa8b79", wall: "#e3cdbd", accent: "#934f50", station: { x: 0, z: 1.35 }, residentPosition: { x: 2.2, z: -.3 },
    fixtures: [fixture("lantern-display", 0, -.7, 2.8, 2.4, .65), fixture("exhibit", -3.8, -2.5, 1.9, 1.8, .9),
      fixture("paper-bench", 4.0, -2.8, 2.68, 1.16, 1.50), fixture("bench", -4.2, 2.1, 2.1, 1, .55)] }),
});

export function getInterior(placeId) { return INTERIORS[placeId] || INTERIORS.hotpot; }
export function canStandInside(room, p, radius = INTERIOR_RADIUS) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return false;
  const b = room.bounds;
  if (p.x < b.minX + radius || p.x > b.maxX - radius || p.z < b.minZ + radius || p.z > b.maxZ - radius) return false;
  // Hosts keep a little personal space; paths never send a traveller through
  // their body. Staff behind counters remain outside the visitor aisle.
  if (room.residentPosition && Math.hypot(p.x - room.residentPosition.x, p.z - room.residentPosition.z) < radius + .3) return false;
  return !room.fixtures.some(f => p.x > f.x - f.w / 2 - radius && p.x < f.x + f.w / 2 + radius &&
    p.z > f.z - f.d / 2 - radius && p.z < f.z + f.d / 2 + radius);
}
export function interiorSegmentClear(room, a, b, radius = INTERIOR_RADIUS) {
  const count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .07));
  for (let i = 0; i <= count; i++) if (!canStandInside(room,
    { x: a.x + (b.x - a.x) * i / count, z: a.z + (b.z - a.z) * i / count }, radius)) return false;
  return true;
}

// Every input uses the same distance budget. Small swept steps prevent a slow
// frame or a diagonal key press from tunnelling through furniture or walls.
export function moveInside(room, position, direction, distance) {
  const length = Math.hypot(direction.x, direction.z);
  const trace = [{ ...position }];
  if (!(length > 0) || !(distance > 0) || !Number.isFinite(distance)) return { position: { ...position }, trace };
  const count = Math.max(1, Math.ceil(distance / .07));
  const dx = direction.x / length * distance / count, dz = direction.z / length * distance / count;
  let p = { ...position };
  for (let i = 0; i < count; i++) {
    let candidate = { x: p.x + dx, z: p.z + dz };
    if (!canStandInside(room, candidate)) {
      const alternatives = [{ x: p.x + dx, z: p.z }, { x: p.x, z: p.z + dz }]
        .sort((a, b) => Math.hypot(b.x - p.x, b.z - p.z) - Math.hypot(a.x - p.x, a.z - p.z));
      candidate = alternatives.find(q => canStandInside(room, q)) || p;
    }
    if (Math.hypot(candidate.x - p.x, candidate.z - p.z) > 1e-8) trace.push(candidate);
    p = candidate;
  }
  return { position: p, trace };
}

// Small room-local A* grid. Both clicks and station navigation follow the same
// inflated furniture collisions as keyboard/touch walking; diagonal corners
// are checked as complete segments, not merely as empty endpoints.
export function planInteriorRoute(room, start, destination) {
  if (!canStandInside(room, start)) return [];
  const cell = .25, b = room.bounds, nodes = [];
  const columns = Math.round((b.maxX - b.minX) / cell) + 1;
  const rows = Math.round((b.maxZ - b.minZ) / cell) + 1;
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const p = { x: b.minX + i * cell, z: b.minZ + j * cell };
    nodes.push(canStandInside(room, p) ? p : null);
  }
  const near = (point, requireLine) => {
    let best = -1, distance = Infinity;
    nodes.forEach((node, index) => {
      if (!node) return;
      const d = Math.hypot(point.x - node.x, point.z - node.z);
      if (d < distance && (!requireLine || interiorSegmentClear(room, point, node))) { best = index; distance = d; }
    });
    return best;
  };
  const source = near(start, true), goal = near(destination, canStandInside(room, destination));
  if (source < 0 || goal < 0) return [];
  const open = new Set([source]), previous = new Map(), cost = new Map([[source, 0]]);
  const estimate = id => Math.hypot(nodes[id].x - nodes[goal].x, nodes[id].z - nodes[goal].z);
  const score = new Map([[source, estimate(source)]]);
  while (open.size) {
    let current = -1, lowest = Infinity;
    for (const id of open) if (score.get(id) < lowest) { current = id; lowest = score.get(id); }
    if (current === goal) {
      const result = [nodes[current]];
      while (previous.has(current)) { current = previous.get(current); result.unshift(nodes[current]); }
      result.unshift({ ...start });
      if (canStandInside(room, destination) && interiorSegmentClear(room, nodes[goal], destination)) result.push({ ...destination });
      const smooth = [result[0]];
      for (let i = 0; i < result.length - 1;) {
        let last = i + 1;
        while (last + 1 < result.length && interiorSegmentClear(room, result[i], result[last + 1])) last++;
        smooth.push(result[last]); i = last;
      }
      return smooth;
    }
    open.delete(current);
    const x = current % columns, z = Math.floor(current / columns);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= columns || nz >= rows) continue;
      const id = nz * columns + nx;
      if (!nodes[id] || !interiorSegmentClear(room, nodes[current], nodes[id])) continue;
      const next = cost.get(current) + Math.hypot(dx, dz) * cell;
      if (next < (cost.get(id) ?? Infinity)) {
        cost.set(id, next); previous.set(id, current); score.set(id, next + estimate(id)); open.add(id);
      }
    }
  }
  return [];
}

export function advanceInteriorRoute(position, route, distance) {
  let p = { ...position }, remaining = Math.max(0, distance), consumed = 0;
  const trace = [{ ...p }];
  for (const target of route) {
    const length = Math.hypot(target.x - p.x, target.z - p.z);
    if (length <= 1e-7) { consumed++; continue; }
    if (remaining >= length) { p = { ...target }; remaining -= length; consumed++; trace.push(p); }
    else { p = { x: p.x + (target.x - p.x) * remaining / length,
      z: p.z + (target.z - p.z) * remaining / length }; if (remaining > 0) trace.push(p); break; }
  }
  return { position: p, consumed, trace };
}

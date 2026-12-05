import { shuffle } from '../../logic/rng.ts';
import type { RNG } from '../../logic/rng.ts';
import type { Point2D, WallPolylineObject } from '../../types/index.ts';
import {
  SHIPWRECK_V2_CAMP_POS,
  SW2_WORLD_HEIGHT,
  SW2_WORLD_WIDTH,
  shipPctToWorld,
  type ShipwreckV2Geometry
} from './geometry.ts';

export const DECK_COL_BOUNDS_PCT = [24.5, 36.5, 48.0, 59.5, 73.5] as const;
export const DECK_ROW_BOUNDS_PCT = [44.0, 60.0, 76.5] as const;

export interface ShipwreckRoomSlot {
  roomKey: string;
  row: number;
  col: number;
  zone: number;
  x: number;
  y: number;
  uPct: number;
  vPct: number;
  isPrimary: boolean;
}

export interface GeneratedShipwreckLayout {
  geometry: ShipwreckV2Geometry;
  slots: ShipwreckRoomSlot[];
  witchPos: Point2D;
  goalPos: Point2D;
}

const roomKey = (r: number, c: number) => `${r},${c}`;

/**
 * Builds randomized interior wooden bulkheads, deck floors, doorways, hatches, and
 * shipwreck props inside the upright ship coordinate frame `(uPct, vPct)`, then
 * tilts them via `shipPctToWorld` to produce 1:1 synchronized collision/sight walls.
 */
export function generateShipwreckV2Layout(
  rng: RNG,
  difficultySteps = 5
): GeneratedShipwreckLayout {
  const cols = 4;
  const rows = 2;

  // Edges among the 7 flooded compartments (0,3 is the Dry Bow Air Pocket)
  // Horizontal edges: (r, c) <-> (r, c+1)
  // Vertical edges: (0, c) <-> (1, c)
  type EdgeDef = {
    a: [number, number];
    b: [number, number];
    kind: 'door' | 'hatch';
    key: string;
  };

  const floodedEdges: EdgeDef[] = [
    // Upper deck flooded doors
    { a: [0, 0], b: [0, 1], kind: 'door', key: '0,0-0,1' },
    { a: [0, 1], b: [0, 2], kind: 'door', key: '0,1-0,2' },
    // Lower bilge flooded doors
    { a: [1, 0], b: [1, 1], kind: 'door', key: '1,0-1,1' },
    { a: [1, 1], b: [1, 2], kind: 'door', key: '1,1-1,2' },
    { a: [1, 2], b: [1, 3], kind: 'door', key: '1,2-1,3' },
    // Vertical deck hatches between Upper & Lower decks
    { a: [0, 0], b: [1, 0], kind: 'hatch', key: '0,0-1,0' },
    { a: [0, 1], b: [1, 1], kind: 'hatch', key: '0,1-1,1' },
    { a: [0, 2], b: [1, 2], kind: 'hatch', key: '0,2-1,2' }
  ];

  // Randomized DFS/Prim spanning tree rooted at (1, 0) Stern Bilge
  const openSet = new Set<string>();
  const visited = new Set<string>([roomKey(1, 0)]);
  const frontier: EdgeDef[] = [];

  const pushAdjacent = (r: number, c: number) => {
    for (const e of floodedEdges) {
      const kA = roomKey(e.a[0], e.a[1]);
      const kB = roomKey(e.b[0], e.b[1]);
      const kMe = roomKey(r, c);
      if (kA === kMe && !visited.has(kB)) frontier.push(e);
      if (kB === kMe && !visited.has(kA)) frontier.push(e);
    }
  };

  pushAdjacent(1, 0);
  while (visited.size < 7 && frontier.length > 0) {
    const idx = Math.floor(rng() * frontier.length);
    const edge = frontier.splice(idx, 1)[0];
    const kA = roomKey(edge.a[0], edge.a[1]);
    const kB = roomKey(edge.b[0], edge.b[1]);
    if (visited.has(kA) && visited.has(kB)) continue;
    openSet.add(edge.key);
    const nextRoom = visited.has(kA) ? edge.b : edge.a;
    visited.add(roomKey(nextRoom[0], nextRoom[1]));
    pushAdjacent(nextRoom[0], nextRoom[1]);
  }

  // Add extra loop doorways/hatches (more on Easy, tighter maze on Hard/Expert)
  const extraCount = difficultySteps <= 4 ? 2 : difficultySteps <= 6 ? 1 : 0;
  const closedCandidates = shuffle(
    floodedEdges.filter((e) => !openSet.has(e.key)),
    rng
  );
  for (let i = 0; i < Math.min(extraCount, closedCandidates.length); i++) {
    openSet.add(closedCandidates[i].key);
  }

  // Always connect (1, 3) Lower Bow <-> (0, 3) Dry Bow Air Pocket via submerged bow hatch
  openSet.add('0,3-1,3');

  const interiorWallsPct: ShipwreckV2Geometry['interiorWallsPct'] = [];
  const wallPolylines: WallPolylineObject[] = [];
  const decorItemsPct: ShipwreckV2Geometry['decorItemsPct'] = [];
  const roomConnections: ShipwreckV2Geometry['roomConnections'] = [];

  const addWallSegmentPct = (
    u1: number,
    v1: number,
    u2: number,
    v2: number,
    kind: 'bulkhead' | 'deck' | 'watertight'
  ) => {
    interiorWallsPct.push({ a: { x: u1, y: v1 }, b: { x: u2, y: v2 }, kind });
    wallPolylines.push({
      points: [shipPctToWorld(u1, v1), shipPctToWorld(u2, v2)],
      closed: false
    });
  };

  // Stern entrance divider: between entry bay (u < 24.5) and upper stern (0,0)
  // On ~50% of seeds, upper stern (0,0) has a bulkhead doorway to entry; otherwise solid bulkhead
  if (rng() < 0.5) {
    addWallSegmentPct(24.5, 44.5, 24.5, 48.0, 'bulkhead');
    addWallSegmentPct(24.5, 55.2, 24.5, 58.0, 'bulkhead');
  } else {
    addWallSegmentPct(24.5, 44.5, 24.5, 57.0, 'bulkhead');
  }

  // 1. Vertical Bulkheads between Columns (c = 0..2)
  for (let r = 0; r < rows; r++) {
    const vTop = DECK_ROW_BOUNDS_PCT[r];
    const vBot = DECK_ROW_BOUNDS_PCT[r + 1];
    const vMid = (vTop + vBot) * 0.5;
    const doorHalf = 3.7; // 7.4% height (~14.4 world units open)

    for (let c = 0; c < cols - 1; c++) {
      const uWall = DECK_COL_BOUNDS_PCT[c + 1];
      const eKey = `${r},${c}-${r},${c + 1}`;

      // Watertight bulkhead separating Fore Midship (0,2) from Dry Bow Air Pocket (0,3)
      if (r === 0 && c === 2) {
        addWallSegmentPct(uWall, vTop - 0.5, uWall, vBot, 'watertight');
        continue;
      }

      if (openSet.has(eKey)) {
        addWallSegmentPct(uWall, vTop, uWall, vMid - doorHalf, 'bulkhead');
        addWallSegmentPct(uWall, vMid + doorHalf, uWall, vBot, 'bulkhead');
        roomConnections.push({ from: roomKey(r, c), to: roomKey(r, c + 1), kind: 'door' });
      } else {
        addWallSegmentPct(uWall, vTop, uWall, vBot, 'bulkhead');
      }
    }
  }

  // 2. Horizontal Deck Floor separating Row 0 (Upper) and Row 1 (Lower)
  const vDeck = DECK_ROW_BOUNDS_PCT[1];
  for (let c = 0; c < cols; c++) {
    const uLeft = DECK_COL_BOUNDS_PCT[c];
    const uRight = DECK_COL_BOUNDS_PCT[c + 1];
    const uMid = (uLeft + uRight) * 0.5;
    const hatchHalf = 2.6; // 5.2% width (~16.1 world units open)
    const eKey = `0,${c}-1,${c}`;

    if (openSet.has(eKey)) {
      addWallSegmentPct(uLeft, vDeck, uMid - hatchHalf, vDeck, 'deck');
      addWallSegmentPct(uMid + hatchHalf, vDeck, uRight, vDeck, 'deck');
      roomConnections.push({ from: roomKey(0, c), to: roomKey(1, c), kind: 'hatch' });
      decorItemsPct.push({
        id: `ladder_${c}`,
        kind: 'ladder',
        uPct: uMid,
        vPct: vDeck
      });
    } else {
      addWallSegmentPct(uLeft, vDeck, uRight, vDeck, 'deck');
    }
  }

  // 3. Procedural Room Decor (placed in corners/sides so centers remain clear for gameplay)
  const decorPools: Array<'barrel' | 'crate' | 'cannon' | 'kelp'> = ['barrel', 'crate', 'cannon', 'kelp'];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 0 && c === 3) continue; // Keep dry air pocket uncluttered
      const uLeft = DECK_COL_BOUNDS_PCT[c];
      const uRight = DECK_COL_BOUNDS_PCT[c + 1];
      const vTop = DECK_ROW_BOUNDS_PCT[r];
      const vBot = DECK_ROW_BOUNDS_PCT[r + 1];
      const uMid = (uLeft + uRight) * 0.5;

      // Circular porthole along flooded upper/mid hull backplate
      if (c >= 1 && c <= 2) {
        decorItemsPct.push({
          id: `porthole_${r}_${c}`,
          kind: 'porthole',
          uPct: uMid + (rng() - 0.5) * 2.2,
          vPct: vTop + 4.4
        });
      }

      // Corner prop (barrel, crate, cannon on upper deck, or deep-sea kelp on bilge floor)
      const pick = r === 0 && rng() < 0.45 ? 'cannon' : decorPools[Math.floor(rng() * decorPools.length)];
      const onLeft = rng() < 0.5;
      decorItemsPct.push({
        id: `prop_${r}_${c}`,
        kind: pick,
        uPct: onLeft ? uLeft + 2.1 : uRight - 2.1,
        vPct: vBot - 2.2,
        rot: Math.round((rng() - 0.5) * 24)
      });

      // Occasional hanging chain from ceiling
      if (rng() < 0.55 && !(r === 1 && c === 0)) {
        decorItemsPct.push({
          id: `chain_${r}_${c}`,
          kind: 'chain',
          uPct: uLeft + 2.8 + rng() * (uRight - uLeft - 5.6),
          vPct: vTop + 1.0
        });
      }
    }
  }

  // 4. Entity Spawn Slots Inside Rooms (all well-cleared from walls & doors)
  const slots: ShipwreckRoomSlot[] = [];
  const roomDefs: Array<{ r: number; c: number; zone: number; dual?: boolean }> = [
    { r: 0, c: 0, zone: 2, dual: true },
    { r: 1, c: 1, zone: 2, dual: true },
    { r: 0, c: 1, zone: 3, dual: true },
    { r: 1, c: 2, zone: 3, dual: true },
    { r: 0, c: 2, zone: 4, dual: true },
    { r: 1, c: 3, zone: 4, dual: true }
  ];

  for (const rd of roomDefs) {
    const uLeft = DECK_COL_BOUNDS_PCT[rd.c];
    const uRight = DECK_COL_BOUNDS_PCT[rd.c + 1];
    const vTop = DECK_ROW_BOUNDS_PCT[rd.r];
    const vBot = DECK_ROW_BOUNDS_PCT[rd.r + 1];
    const uMid = (uLeft + uRight) * 0.5;
    const vMid = (vTop + vBot) * 0.5;

    if (rd.dual) {
      // Two well-separated slots inside the room (~17 world units apart, >= 9 units from walls)
      const p1 = shipPctToWorld(uLeft + 3.0, vMid - 1.2);
      const p2 = shipPctToWorld(uRight - 3.0, vMid + 1.6);
      slots.push(
        {
          roomKey: roomKey(rd.r, rd.c),
          row: rd.r,
          col: rd.c,
          zone: rd.zone,
          x: p1.x,
          y: p1.y,
          uPct: uLeft + 3.0,
          vPct: vMid - 1.2,
          isPrimary: true
        },
        {
          roomKey: roomKey(rd.r, rd.c),
          row: rd.r,
          col: rd.c,
          zone: rd.zone,
          x: p2.x,
          y: p2.y,
          uPct: uRight - 3.0,
          vPct: vMid + 1.6,
          isPrimary: false
        }
      );
    } else {
      const p = shipPctToWorld(uMid, vMid);
      slots.push({
        roomKey: roomKey(rd.r, rd.c),
        row: rd.r,
        col: rd.c,
        zone: rd.zone,
        x: p.x,
        y: p.y,
        uPct: uMid,
        vPct: vMid,
        isPrimary: true
      });
    }
  }

  const witchPos = shipPctToWorld(30.5, 68.5); // Stern Bilge (1, 0) inside the hull entrance
  const goalPos = shipPctToWorld(67.2, 49.5);  // Dry Bow Forecastle Air Pocket (0, 3)

  return {
    geometry: {
      worldWidth: SW2_WORLD_WIDTH,
      worldHeight: SW2_WORLD_HEIGHT,
      campPos: { ...SHIPWRECK_V2_CAMP_POS },
      wallPolylines,
      interiorWallsPct,
      decorItemsPct,
      roomConnections
    },
    slots,
    witchPos,
    goalPos
  };
}

import { shuffle } from '../../logic/rng.ts';
import type { RNG } from '../../logic/rng.ts';
import type { Point2D, WallPolylineObject } from '../../types/index.ts';
import {
  SHIPWRECK_V2_CAMP_POS,
  SW2_WORLD_HEIGHT,
  SW2_WORLD_WIDTH,
  shipPctToWorld,
  type ShipwreckV2Geometry,
  type ShipwreckV2RoomTheme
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
  isExterior?: boolean;
  exteriorSide?: 'left_mast' | 'right_keel';
}

export interface GeneratedShipwreckLayout {
  geometry: ShipwreckV2Geometry;
  slots: ShipwreckRoomSlot[];
  witchPos: Point2D;
  goalPos: Point2D;
}

const roomKey = (r: number, c: number) => `${r},${c}`;

const ROOM_THEME_MAP: Record<string, ShipwreckV2RoomTheme> = {
  '0,0': 'captains_chartroom',
  '1,0': 'stern_bilge',
  '0,1': 'gun_deck',
  '1,1': 'cargo_rum_hold',
  '0,2': 'galley_mess',
  '1,2': 'coral_armory',
  '1,3': 'forepeak_brig'
};

/**
 * Builds randomized interior wooden bulkheads, deck floors, doorways, hatches, and
 * shipwreck props inside the upright ship coordinate frame `(uPct, vPct)`, then
 * tilts them via `shipPctToWorld` (-37 deg) to produce 1:1 synchronized walls.
 *
 * The Sea Witch sits right OUTSIDE the shattered stern breach, with 2 optional exterior
 * reef/keel slots and all 7 flooded interior rooms housing most of the adventure.
 */
export function generateShipwreckV2Layout(
  rng: RNG,
  difficultySteps = 5
): GeneratedShipwreckLayout {
  const cols = 4;
  const rows = 2;

  type EdgeDef = {
    a: [number, number];
    b: [number, number];
    kind: 'door' | 'hatch';
    key: string;
  };

  const floodedEdges: EdgeDef[] = [
    { a: [0, 0], b: [0, 1], kind: 'door', key: '0,0-0,1' },
    { a: [0, 1], b: [0, 2], kind: 'door', key: '0,1-0,2' },
    { a: [1, 0], b: [1, 1], kind: 'door', key: '1,0-1,1' },
    { a: [1, 1], b: [1, 2], kind: 'door', key: '1,1-1,2' },
    { a: [1, 2], b: [1, 3], kind: 'door', key: '1,2-1,3' },
    { a: [0, 0], b: [1, 0], kind: 'hatch', key: '0,0-1,0' },
    { a: [0, 1], b: [1, 1], kind: 'hatch', key: '0,1-1,1' },
    { a: [0, 2], b: [1, 2], kind: 'hatch', key: '0,2-1,2' }
  ];

  // Spanning tree over the 7 flooded compartments rooted at (1, 0) Stern Bilge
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

  const extraCount = difficultySteps <= 5 ? 2 : 1;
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
  const roomThemes: ShipwreckV2Geometry['roomThemes'] = [];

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

  // Stern entrance upper divider: partial bulkhead between stern breach and (0,0)
  if (rng() < 0.5) {
    addWallSegmentPct(24.5, 44.5, 24.5, 48.0, 'bulkhead');
    addWallSegmentPct(24.5, 55.2, 24.5, 57.5, 'bulkhead');
    decorItemsPct.push({
      id: 'doorframe_entry',
      kind: 'doorframe',
      uPct: 24.5,
      vPct: 51.6
    });
  } else {
    addWallSegmentPct(24.5, 44.5, 24.5, 56.5, 'bulkhead');
  }

  // 1. Vertical Bulkheads between Columns (c = 0..2)
  for (let r = 0; r < rows; r++) {
    const vTop = DECK_ROW_BOUNDS_PCT[r];
    const vBot = DECK_ROW_BOUNDS_PCT[r + 1];
    const vMid = (vTop + vBot) * 0.5;
    const doorHalf = 4.0; // generous ~14 world units clear

    for (let c = 0; c < cols - 1; c++) {
      const uWall = DECK_COL_BOUNDS_PCT[c + 1];
      const eKey = `${r},${c}-${r},${c + 1}`;

      if (r === 0 && c === 2) {
        addWallSegmentPct(uWall, vTop - 0.5, uWall, vBot, 'watertight');
        continue;
      }

      if (openSet.has(eKey)) {
        addWallSegmentPct(uWall, vTop, uWall, vMid - doorHalf, 'bulkhead');
        addWallSegmentPct(uWall, vMid + doorHalf, uWall, vBot, 'bulkhead');
        roomConnections.push({ from: roomKey(r, c), to: roomKey(r, c + 1), kind: 'door' });
        decorItemsPct.push({
          id: `doorframe_${r}_${c}`,
          kind: 'doorframe',
          uPct: uWall,
          vPct: vMid
        });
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
    const uMid = c === 3 ? 65.0 : (uLeft + uRight) * 0.5;
    const hatchHalf = 2.9; // ~14.2 world units clear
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

  // 3. Hull Breaches (Upper Gunport Breach & Lower Keel Breach) + Distinct Room Themes, Corals & Wreckage Trash
  decorItemsPct.push(
    { id: 'breach_upper_0_1', kind: 'breach_upper', uPct: 42.4, vPct: 44.0 },
    { id: 'breach_lower_1_1', kind: 'breach_lower', uPct: 42.5, vPct: 76.65 }
  );

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 0 && c === 3) continue;
      const rKey = roomKey(r, c);
      const theme = ROOM_THEME_MAP[rKey] || 'cargo_rum_hold';
      const uLeft = DECK_COL_BOUNDS_PCT[c];
      const uRight = DECK_COL_BOUNDS_PCT[c + 1];
      const vTop = DECK_ROW_BOUNDS_PCT[r];
      const vBot = DECK_ROW_BOUNDS_PCT[r + 1];
      const uMid = (uLeft + uRight) * 0.5;

      roomThemes.push({ roomKey: rKey, theme, uLeft, uRight, vTop, vBot });

      const jitter = (amt: number) => (rng() - 0.5) * amt;

      if (theme === 'captains_chartroom') {
        decorItemsPct.push(
          { id: `${rKey}_rug`, kind: 'rug', uPct: uMid, vPct: vBot - 3.6 },
          { id: `${rKey}_chart`, kind: 'chart_table', uPct: uMid - 1.5, vPct: vTop + 4.8 },
          { id: `${rKey}_bottle`, kind: 'bottle', uPct: uRight - 2.3, vPct: vBot - 2.2, rot: -18 },
          { id: `${rKey}_kelp`, kind: 'kelp', uPct: uLeft + 1.9, vPct: vBot - 2.2 }
        );
      } else if (theme === 'stern_bilge') {
        decorItemsPct.push(
          { id: `${rKey}_plank`, kind: 'plank_debris', uPct: uLeft + 2.4, vPct: vBot - 2.2, rot: 14 },
          { id: `${rKey}_boot`, kind: 'boot', uPct: uMid + 1.8, vPct: vBot - 2.4, rot: -15 },
          { id: `${rKey}_coral`, kind: 'coral_orange', uPct: uLeft + 1.6, vPct: vTop + 4.4 },
          { id: `${rKey}_kelp`, kind: 'kelp', uPct: uRight - 2.1, vPct: vBot - 2.0 },
          { id: `${rKey}_chain`, kind: 'chain', uPct: uMid - 1.5, vPct: vTop + 1.0 }
        );
      } else if (theme === 'gun_deck') {
        decorItemsPct.push(
          { id: `${rKey}_cannon_a`, kind: 'cannon', uPct: uLeft + 2.6, vPct: vTop + 4.5, rot: -6 },
          { id: `${rKey}_cannon_b`, kind: 'cannon', uPct: uRight - 2.6, vPct: vTop + 4.6, rot: 5 },
          { id: `${rKey}_balls`, kind: 'cannonballs', uPct: uRight - 2.4, vPct: vBot - 2.1 },
          { id: `${rKey}_coral`, kind: 'coral_pink', uPct: uLeft + 2.2, vPct: vTop + 1.8 },
          { id: `${rKey}_plank`, kind: 'plank_debris', uPct: uMid + jitter(1.5), vPct: vBot - 2.0, rot: -12 }
        );
      } else if (theme === 'cargo_rum_hold') {
        decorItemsPct.push(
          { id: `${rKey}_barrel`, kind: 'barrel', uPct: uLeft + 2.1, vPct: vBot - 2.4, rot: -14 },
          { id: `${rKey}_crate`, kind: 'crate', uPct: uRight - 2.3, vPct: vBot - 2.2, rot: 10 },
          { id: `${rKey}_net`, kind: 'net', uPct: uLeft + 2.4, vPct: vTop + 3.8 },
          { id: `${rKey}_rope`, kind: 'rope_coil', uPct: uMid + 2.0, vPct: vBot - 2.1 },
          { id: `${rKey}_anemone`, kind: 'anemone', uPct: uMid - 1.4, vPct: vBot - 1.6 }
        );
      } else if (theme === 'galley_mess') {
        decorItemsPct.push(
          { id: `${rKey}_porthole`, kind: 'porthole', uPct: uMid, vPct: vTop + 3.8 },
          { id: `${rKey}_pot`, kind: 'galley_pot', uPct: uLeft + 2.5, vPct: vBot - 2.4 },
          { id: `${rKey}_bottle`, kind: 'bottle', uPct: uRight - 2.4, vPct: vBot - 2.1, rot: 28 },
          { id: `${rKey}_barrel`, kind: 'barrel', uPct: uRight - 2.1, vPct: vTop + 4.8, rot: 18 },
          { id: `${rKey}_kelp`, kind: 'kelp', uPct: uLeft + 1.8, vPct: vTop + 4.8 }
        );
      } else if (theme === 'coral_armory') {
        decorItemsPct.push(
          { id: `${rKey}_arms`, kind: 'cutlass_shield', uPct: uMid, vPct: vTop + 4.0 },
          { id: `${rKey}_coral_p`, kind: 'coral_pink', uPct: uLeft + 2.2, vPct: vBot - 2.4 },
          { id: `${rKey}_coral_v`, kind: 'coral_purple', uPct: uRight - 2.2, vPct: vBot - 2.5 },
          { id: `${rKey}_kelp`, kind: 'kelp', uPct: uMid + 2.4, vPct: vBot - 2.2 },
          { id: `${rKey}_chain`, kind: 'chain', uPct: uLeft + 2.4, vPct: vTop + 1.0 }
        );
      } else if (theme === 'forepeak_brig') {
        decorItemsPct.push(
          { id: `${rKey}_bars`, kind: 'brig_bars', uPct: uMid + 1.0, vPct: vTop + 5.2 },
          { id: `${rKey}_anemone`, kind: 'anemone', uPct: uLeft + 2.3, vPct: vBot - 2.2 },
          { id: `${rKey}_coral_o`, kind: 'coral_orange', uPct: uRight - 3.6, vPct: vBot - 2.0 },
          { id: `${rKey}_boot`, kind: 'boot', uPct: uLeft + 4.0, vPct: vBot - 2.4, rot: 12 },
          { id: `${rKey}_barnacles`, kind: 'barnacles', uPct: uRight - 2.4, vPct: vTop + 5.4 }
        );
      }
    }
  }

  // 4. Interior Room Slots (all 7 flooded rooms!) + 2 Opposite-Side Exterior Spots
  const slots: ShipwreckRoomSlot[] = [];
  const roomDefs: Array<{ r: number; c: number; zone: number }> = [
    { r: 1, c: 0, zone: 2 },
    { r: 0, c: 0, zone: 2 },
    { r: 1, c: 1, zone: 2 },
    { r: 0, c: 1, zone: 3 },
    { r: 1, c: 2, zone: 3 },
    { r: 0, c: 2, zone: 4 },
    { r: 1, c: 3, zone: 4 }
  ];

  for (const rd of roomDefs) {
    const uLeft = DECK_COL_BOUNDS_PCT[rd.c];
    const uRight = DECK_COL_BOUNDS_PCT[rd.c + 1];
    const vTop = DECK_ROW_BOUNDS_PCT[rd.r];
    const vBot = DECK_ROW_BOUNDS_PCT[rd.r + 1];
    const vMid = (vTop + vBot) * 0.5;

    const u1 = rd.r === 1 && rd.c === 3 ? 63.2 : uLeft + 2.8;
    const v1 = rd.r === 1 && rd.c === 3 ? 69.2 : vMid - 1.4;
    const u2 = rd.r === 1 && rd.c === 3 ? 67.2 : uRight - 2.8;
    const v2 = rd.r === 1 && rd.c === 3 ? 71.2 : vMid + 1.6;
    const p1 = shipPctToWorld(u1, v1);
    const p2 = shipPctToWorld(u2, v2);
    slots.push(
      {
        roomKey: roomKey(rd.r, rd.c),
        row: rd.r,
        col: rd.c,
        zone: rd.zone,
        x: p1.x,
        y: p1.y,
        uPct: u1,
        vPct: v1,
        isPrimary: true
      },
      {
        roomKey: roomKey(rd.r, rd.c),
        row: rd.r,
        col: rd.c,
        zone: rd.zone,
        x: p2.x,
        y: p2.y,
        uPct: u2,
        vPct: v2,
        isPrimary: false
      }
    );
  }

  // 2 Opposite-Side Exterior Spots:
  // - Left/Upper Mast & Coral Reef outside Upper Gunport Breach (0, 1)
  // - Right/Lower Keel Cargo Spill outside Lower Keel Breach (1, 1)
  const extMast = shipPctToWorld(42.5, 33.0);
  const extKeel = shipPctToWorld(39.5, 83.5);
  slots.push(
    {
      roomKey: 'ext_mast',
      row: 0,
      col: 1,
      zone: 2,
      x: extMast.x,
      y: extMast.y,
      uPct: 42.5,
      vPct: 33.0,
      isPrimary: false,
      isExterior: true,
      exteriorSide: 'left_mast'
    },
    {
      roomKey: 'ext_keel',
      row: 1,
      col: 1,
      zone: 2,
      x: extKeel.x,
      y: extKeel.y,
      uPct: 39.5,
      vPct: 83.5,
      isPrimary: false,
      isExterior: true,
      exteriorSide: 'right_keel'
    }
  );

  // Sea Witch hovers right OUTSIDE the shattered stern breach
  const witchPos = shipPctToWorld(10.5, 66.0);
  // Captain's Chest rests level on the wedged oak shelf inside the dry Bow Air Pocket
  const goalPos = shipPctToWorld(70.5, 52.5);

  return {
    geometry: {
      worldWidth: SW2_WORLD_WIDTH,
      worldHeight: SW2_WORLD_HEIGHT,
      campPos: { ...SHIPWRECK_V2_CAMP_POS },
      wallPolylines,
      interiorWallsPct,
      roomThemes,
      decorItemsPct,
      roomConnections
    },
    slots,
    witchPos,
    goalPos
  };
}

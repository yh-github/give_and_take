/** Paints the island's scenery into one texture. The painted PNGs are used where they exist; the rest is inked here. */
import type { PlacedSprite } from '../../../components/terrain/terrainRenderer.ts';
import { ARCH_FOOT, channelsUnder, lattice, type Island, type Standing, type TreeKind } from './buildIsland.ts';
import type { PropKind } from './plan.ts';

type Ctx = CanvasRenderingContext2D;
type Pt = readonly [number, number];

const INK = '#23221c';
const ATLAS = { width: 2048, height: 3072 };
const PNG_SPRITES = {
  cottage: 'hero_cottage.png', stall: 'market_stall_red.png', cart: 'market_cart_blue.png', wagon: 'farm_wagon.png',
  apple_tree: 'apple_tree.png', troll_bridge: 'unused/bridge_troll_guarding.png'
} as const;

const poly = (g: Ctx, points: readonly Pt[], fill: string | null, line = 3) => {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (line) { g.strokeStyle = INK; g.lineWidth = line; g.stroke(); }
};
const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, fill: string, line = 0) => {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (line) { g.strokeStyle = INK; g.lineWidth = line; g.stroke(); }
};
const groundShadow = (g: Ctx, x: number, y: number, rx: number, ry = rx * 0.32) => oval(g, x, y, rx, ry, 'rgba(20,28,16,0.34)');

function pine(g: Ctx, seed: number, tones: readonly [dark: string, mid: string, light: string], snow: boolean) {
  const rnd = (k: number) => lattice(k, seed, 77);
  groundShadow(g, 134, 236, 58);
  poly(g, [[119, 200], [137, 200], [139, 238], [117, 238]], '#5d4028');
  const tiers = 5;
  for (let t = 0; t < tiers; t++) {
    const bottom = 218 - t * 41;
    const half = 74 - t * 13.5;
    const top = Math.max(10, bottom - 78);
    const jag = 6;
    const hem: Pt[] = [];
    for (let k = 0; k <= jag * 2; k++) {
      const u = k / (jag * 2);
      const droop = Math.sin(Math.PI * u) * 13;
      hem.push([128 + (u * 2 - 1) * half, bottom + droop - (k % 2 ? 9 + rnd(t * 20 + k) * 6 : 0)]);
    }
    const body: Pt[] = [[128, top], ...hem.slice().reverse()];
    poly(g, body, tones[0], 5);
    g.save();
    g.beginPath();
    body.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.clip();
    poly(g, [[128, top], [128 + half * 0.35, bottom + 6], [128 - half * 1.1, bottom + 14]], tones[1], 0);
    for (let k = 0; k < 6; k++) {
      const x = 128 - half * (0.15 + rnd(t * 9 + k) * 0.75);
      const y = top + 26 + rnd(t * 7 + k + 50) * 44;
      poly(g, [[x, y], [x + 13, y + 15], [x + 2, y + 11], [x - 9, y + 17]], tones[2], 0);
    }
    if (snow) poly(g, [[128, top - 2], [128 + half * 0.42, bottom - 24], [128 + half * 0.12, bottom - 31], [128 - half * 0.2, bottom - 14], [128 - half * 0.42, bottom - 24], [128 - half * 0.72, bottom - 4]], '#eef4fb', 0);
    g.restore();
  }
}

function oak(g: Ctx, seed: number, tones: readonly [string, string, string]) {
  const rnd = (k: number) => lattice(k, seed, 78);
  groundShadow(g, 134, 232, 76);
  poly(g, [[112, 160], [146, 160], [142, 205], [156, 236], [102, 236], [114, 205]], '#6b4a2d', 4);
  const puffs = Array.from({ length: 11 }, (_, k) => {
    const a = (k / 10) * Math.PI * 2;
    const inner = k === 10;
    return { x: 128 + (inner ? 0 : Math.cos(a) * (58 + rnd(k) * 10)), y: 98 + (inner ? 0 : Math.sin(a) * (44 + rnd(k + 20) * 8)), r: inner ? 58 : 33 + rnd(k + 40) * 9 };
  });
  for (const p of puffs) oval(g, p.x, p.y, p.r + 3.5, p.r + 3.5, INK);
  for (const p of puffs) oval(g, p.x, p.y, p.r, p.r, tones[0]);
  for (const p of puffs) oval(g, p.x - 5, p.y - 8, p.r * 0.82, p.r * 0.76, tones[1]);
  for (const p of puffs) if (p.y < 118) oval(g, p.x - 11, p.y - 14, p.r * 0.48, p.r * 0.38, tones[2]);
  g.strokeStyle = 'rgba(28,40,18,0.6)';
  g.lineWidth = 3;
  for (let k = 0; k < 9; k++) {
    const [x, y] = [80 + rnd(k + 60) * 96, 62 + rnd(k + 80) * 80];
    g.beginPath();
    g.arc(x, y, 9, 0.3, 2.5);
    g.stroke();
  }
}

function bramble(g: Ctx) {
  groundShadow(g, 128, 226, 112, 26);
  for (let k = 0; k < 15; k++) {
    const x = 34 + lattice(k, 1, 5) * 188;
    const y = 128 + lattice(k, 2, 5) * 78;
    const r = 26 + lattice(k, 3, 5) * 20;
    oval(g, x, y, r, r * 0.86, k % 3 ? '#2b4420' : '#365327', 4);
    oval(g, x - 6, y - 8, r * 0.5, r * 0.36, '#4c6b30');
  }
  g.strokeStyle = '#4a3021';
  for (let k = 0; k < 8; k++) {
    const x = 20 + k * 28;
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(x, 224);
    g.bezierCurveTo(x - 30, 150, x + 60, 70 + lattice(k, 4, 5) * 40, x + 40, 160);
    g.stroke();
  }
}

/** A gabled house seen from the south-west. */
function house(g: Ctx, roof: readonly [light: string, dark: string], wall: readonly [string, string], logs: boolean) {
  groundShadow(g, 134, 218, 104, 24);
  poly(g, [[40, 128], [112, 152], [112, 226], [40, 194]], wall[1], 4);
  poly(g, [[112, 152], [218, 122], [218, 194], [112, 226]], wall[0], 4);
  poly(g, [[40, 128], [74, 62], [112, 152]], wall[1], 4);
  if (logs) {
    g.strokeStyle = 'rgba(35,24,14,0.7)';
    g.lineWidth = 3;
    for (let k = 1; k < 5; k++) {
      g.beginPath();
      g.moveTo(40, 128 + k * 13.5); g.lineTo(112, 152 + k * 15); g.lineTo(218, 122 + k * 14.5);
      g.stroke();
    }
  }
  poly(g, [[152, 168], [180, 160], [180, 206], [152, 214]], '#4b2f1c', 3);
  poly(g, [[190, 150], [208, 145], [208, 166], [190, 171]], '#ffd977', 3);
  poly(g, [[62, 146], [84, 153], [84, 176], [62, 168]], '#ffd977', 3);
  poly(g, [[168, 44], [186, 40], [186, 88], [168, 88]], '#7a746b', 4);
  poly(g, [[74, 50], [186, 26], [236, 122], [118, 156]], roof[0], 5);
  poly(g, [[74, 50], [118, 156], [104, 160], [70, 76], [38, 138], [26, 132]], roof[1], 5);
  g.strokeStyle = 'rgba(40,18,10,0.45)';
  g.lineWidth = 3;
  for (let k = 1; k < 5; k++) {
    const u = k / 5;
    g.beginPath();
    g.moveTo(74 + 44 * u, 50 + 106 * u); g.lineTo(186 + 50 * u, 26 + 96 * u);
    g.stroke();
  }
}

function mineGate(g: Ctx) {
  // 512 square. Two carved pillars and a stepped gable cut into the rock.
  groundShadow(g, 256, 474, 230, 32);
  poly(g, [[34, 480], [46, 190], [110, 128], [176, 60], [256, 18], [336, 60], [402, 128], [466, 190], [478, 480]], '#5d5a55', 7);
  poly(g, [[70, 478], [80, 206], [140, 146], [256, 58], [372, 146], [432, 206], [442, 478]], '#7f7b72', 5);
  poly(g, [[256, 58], [372, 146], [432, 206], [442, 478], [400, 478], [392, 226], [256, 100]], '#666259', 0);
  poly(g, [[150, 478], [150, 268], [192, 206], [256, 180], [320, 206], [362, 268], [362, 478]], '#15130f', 7);
  const glow = g.createRadialGradient(256, 470, 8, 256, 440, 130);
  glow.addColorStop(0, 'rgba(255,170,70,0.75)');
  glow.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = glow;
  g.fillRect(154, 270, 204, 208);
  g.strokeStyle = '#4a321d';
  g.lineWidth = 9;
  for (const x of [226, 286]) { g.beginPath(); g.moveTo(256 + (x - 256) * 0.4, 330); g.lineTo(x, 478); g.stroke(); }
  g.lineWidth = 5;
  for (let y = 350; y < 478; y += 22) { const w = 14 + (y - 330) * 0.2; g.beginPath(); g.moveTo(256 - w, y); g.lineTo(256 + w, y); g.stroke(); }
  // Voussoirs, with runes that glow
  for (let k = 0; k < 9; k++) {
    const a = Math.PI + (k / 8) * Math.PI;
    const [x, y] = [256 + Math.cos(a) * 128, 290 + Math.sin(a) * 128];
    g.save();
    g.translate(x, y);
    g.rotate(a + Math.PI / 2);
    poly(g, [[-22, -20], [22, -20], [18, 20], [-18, 20]], k % 2 ? '#98938a' : '#a8a398', 4);
    g.strokeStyle = '#f7b955';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-5, 11); g.lineTo(-5, -11); g.lineTo(6, k % 2 ? 0 : -4);
    if (k % 3) { g.moveTo(-5, 2); g.lineTo(6, 9); }
    g.stroke();
    g.restore();
  }
  // Dwarf statues holding braziers
  for (const [x, s] of [[104, 1], [408, -1]] as const) {
    poly(g, [[x - 38, 478], [x - 32, 440], [x + 32, 440], [x + 38, 478]], '#8e8a80', 5);
    poly(g, [[x - 28, 440], [x - 30, 360], [x + 30, 360], [x + 28, 440]], '#9c978c', 5);
    poly(g, [[x - 24, 350], [x + 24, 350], [x + 16, 412], [x, 428], [x - 16, 412]], '#b5b0a4', 4);
    poly(g, [[x - 26, 350], [x - 20, 312], [x, 292], [x + 20, 312], [x + 26, 350]], '#7c776e', 5);
    const f = x + s * 34;
    oval(g, f, 344, 34, 34, 'rgba(255,170,60,0.28)');
    poly(g, [[f - 12, 356], [f, 312], [f + 12, 356]], '#ffb347', 3);
    poly(g, [[f - 15, 356], [f + 15, 356], [f + 8, 372], [f - 8, 372]], '#4a4640', 4);
  }
  poly(g, [[222, 120], [290, 120], [282, 158], [230, 158]], '#b5b0a4', 4);
  g.strokeStyle = '#4b463d';
  g.lineWidth = 6;
  g.beginPath(); g.moveTo(240, 150); g.lineTo(270, 128); g.moveTo(272, 150); g.lineTo(242, 128); g.stroke();
}

function sailboat(g: Ctx, sail: string) {
  oval(g, 128, 216, 84, 16, 'rgba(225,245,245,0.5)');
  poly(g, [[56, 178], [200, 172], [178, 216], [80, 218]], '#7d4e2b', 5);
  poly(g, [[56, 178], [200, 172], [196, 184], [60, 190]], '#a8703f', 3);
  poly(g, [[122, 22], [130, 22], [130, 178], [122, 178]], '#5a3a20', 3);
  poly(g, [[134, 30], [196, 158], [134, 164]], sail, 5);
  poly(g, [[118, 48], [118, 162], [68, 160]], '#efe6d0', 5);
}

function tallShip(g: Ctx) {
  oval(g, 256, 470, 200, 26, 'rgba(225,245,245,0.5)');
  poly(g, [[60, 330], [120, 350], [390, 350], [452, 300], [430, 420], [386, 470], [128, 470], [84, 420]], '#6d4224', 8);
  poly(g, [[66, 350], [120, 368], [392, 368], [448, 322], [442, 346], [392, 390], [118, 390], [74, 372]], '#a06a3a', 4);
  for (let x = 140; x < 390; x += 46) poly(g, [[x, 404], [x + 20, 404], [x + 20, 424], [x, 424]], '#2a1a10', 3);
  poly(g, [[442, 306], [506, 262], [504, 272], [444, 324]], '#5a3a20', 4);
  for (const [x, w, top] of [[150, 84, 90], [256, 104, 30], [356, 80, 84]] as const) {
    poly(g, [[x - 5, top], [x + 5, top], [x + 6, 350], [x - 6, 350]], '#5a3a20', 4);
    const h = (330 - top) / 2.2;
    for (let k = 0; k < 2; k++) {
      const y = top + 16 + k * (h + 6);
      const half = (w / 2) * (0.8 + k * 0.25);
      g.beginPath();
      g.moveTo(x - half, y);
      g.lineTo(x + half, y);
      g.quadraticCurveTo(x + half + 16, y + h * 0.5, x + half, y + h);
      g.quadraticCurveTo(x, y + h * 0.82, x - half, y + h);
      g.quadraticCurveTo(x - half + 16, y + h * 0.5, x - half, y);
      g.fillStyle = k ? '#f3ead6' : '#fbf5e6';
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 5;
      g.stroke();
    }
    poly(g, [[x, top - 18], [x + 34, top - 10], [x, top]], '#c43d33', 3);
  }
}

const painters: Record<string, { w: number; h: number; paint: (g: Ctx) => void }> = {
  ...Object.fromEntries([1, 2, 3].map((s) => [`pine_${s}`, { w: 256, h: 256, paint: (g: Ctx) => pine(g, s, [['#1d3a24', '#2c5230', '#44703a'], ['#22412a', '#335c36', '#4d7a42'], ['#1b3524', '#28492f', '#3c6539']][s - 1] as [string, string, string], false) }])),
  ...Object.fromEntries([1, 2, 3].map((s) => [`oak_${s}`, { w: 256, h: 256, paint: (g: Ctx) => oak(g, s, [['#33561f', '#4c7a2a', '#76a03c'], ['#2c4d1f', '#416c28', '#668f37'], ['#3b5a20', '#5a822e', '#8aab45']][s - 1] as [string, string, string]) }])),
  ...Object.fromEntries([1, 2].map((s) => [`snow_pine_${s}`, { w: 256, h: 256, paint: (g: Ctx) => pine(g, s + 5, ['#22403c', '#33574f', '#4b7268'], true) }])),
  bramble_1: { w: 256, h: 256, paint: bramble },
  cabin: { w: 256, h: 256, paint: (g) => house(g, ['#b5492f', '#7f2f20'], ['#a8713f', '#7e5230'], true) },
  house_red: { w: 256, h: 256, paint: (g) => house(g, ['#c4573a', '#8a3826'], ['#efe0be', '#c9b48a'], false) },
  house_blue: { w: 256, h: 256, paint: (g) => house(g, ['#4f86b3', '#335d82'], ['#efe0be', '#c9b48a'], false) },
  cave_gate: { w: 512, h: 512, paint: mineGate },
  ship: { w: 512, h: 512, paint: tallShip },
  boat: { w: 256, h: 256, paint: (g) => sailboat(g, '#f6eedb') },
  stump: {
    w: 128, h: 128, paint: (g) => {
      groundShadow(g, 66, 104, 48);
      poly(g, [[28, 58], [100, 58], [108, 106], [84, 100], [62, 112], [42, 100], [20, 106]], '#6f4a2c', 4);
      oval(g, 64, 56, 38, 17, '#d9b57c', 4);
      oval(g, 64, 56, 20, 9, '#c39a60', 2);
    }
  },
  logs: {
    w: 256, h: 256, paint: (g) => {
      groundShadow(g, 130, 222, 108, 22);
      for (const [x, y] of [[62, 190], [112, 200], [86, 146]] as const) {
        poly(g, [[x, y - 26], [x + 100, y - 52], [x + 112, y - 4], [x, y + 26]], '#85592f', 5);
        oval(g, x, y, 25, 27, '#ddb981', 5);
        oval(g, x, y, 12, 13, '#c39a60', 3);
      }
    }
  },
  raft: {
    w: 256, h: 256, paint: (g) => {
      groundShadow(g, 128, 210, 112, 26);
      for (let k = 0; k < 6; k++) poly(g, [[22 + k * 8, 142 + k * 13], [196 + k * 8, 116 + k * 13], [200 + k * 8, 130 + k * 13], [26 + k * 8, 156 + k * 13]], k % 2 ? '#9a6a3a' : '#b07c46', 4);
      for (const x of [66, 178]) poly(g, [[x, 130 - (x - 66) * 0.14], [x + 12, 128 - (x - 66) * 0.14], [x + 56, 212 - (x - 66) * 0.14], [x + 44, 214 - (x - 66) * 0.14]], '#e0cf9f', 3);
    }
  },
  boulder: {
    w: 128, h: 128, paint: (g) => {
      groundShadow(g, 66, 106, 58);
      poly(g, [[8, 100], [14, 54], [44, 20], [86, 18], [114, 52], [122, 98], [92, 112], [36, 112]], '#6d6b62', 5);
      poly(g, [[14, 54], [44, 20], [86, 18], [114, 52], [80, 62], [40, 60]], '#a3a092', 3);
      poly(g, [[22, 46], [44, 20], [72, 19], [58, 38]], '#7c9440', 0);
    }
  },
  tent: {
    w: 256, h: 256, paint: (g) => {
      groundShadow(g, 128, 220, 116, 24);
      poly(g, [[20, 214], [92, 52], [150, 224]], '#d8a854', 6);
      poly(g, [[92, 52], [196, 36], [240, 196], [150, 224]], '#c08a3c', 6);
      poly(g, [[72, 216], [92, 92], [118, 220]], '#3a2616', 4);
      poly(g, [[158, 76], [190, 70], [198, 104], [166, 112]], '#a84a3a', 3);
      poly(g, [[182, 140], [214, 132], [222, 162], [190, 172]], '#4f7f8f', 3);
      poly(g, [[40, 170], [58, 130], [66, 164], [50, 196]], '#7d9a48', 3);
    }
  },
  reeds: {
    w: 128, h: 128, paint: (g) => {
      g.lineCap = 'round';
      for (let k = 0; k < 17; k++) {
        const x = 22 + lattice(k, 1, 62) * 84;
        const top = 18 + lattice(k, 2, 62) * 50;
        const lean = (lattice(k, 3, 62) - 0.4) * 26;
        for (const [colour, w] of [[INK, 7], [k % 3 ? '#5d8a35' : '#86ad49', 4]] as const) {
          g.strokeStyle = colour;
          g.lineWidth = w;
          g.beginPath();
          g.moveTo(x, 118);
          g.quadraticCurveTo(x, 70, x + lean, top);
          g.stroke();
        }
        if (k % 4 === 0) oval(g, x + lean, top + 6, 5, 13, '#7a4c28', 2.5);
      }
    }
  },
  lilies: {
    w: 128, h: 128, paint: (g) => {
      for (const [x, y, r] of [[36, 74, 24], [82, 62, 20], [70, 96, 26], [106, 88, 14]] as const) {
        oval(g, x, y, r, r * 0.52, '#4f8a3f', 3);
        poly(g, [[x, y], [x + r, y - r * 0.3], [x + r * 1.05, y + r * 0.12]], '#2f8597', 0);
        oval(g, x - r * 0.25, y - r * 0.12, r * 0.4, r * 0.17, '#7db35a');
      }
      for (const [x, y] of [[68, 88], [36, 68]] as const) {
        for (const dx of [-7, 0, 7]) oval(g, x + dx, y - (dx ? 3 : 7), 5, 8, '#f8e4ee', 2);
        oval(g, x, y - 2, 4, 3, '#f2c14e');
      }
    }
  },
  jetty: {
    w: 256, h: 256, paint: (g) => {
      for (const [x, y] of [[36, 150], [96, 176], [156, 202], [208, 226], [66, 120], [186, 172]] as const) poly(g, [[x, y - 14], [x + 10, y - 14], [x + 10, y + 22], [x, y + 22]], '#4a2f1a', 3);
      poly(g, [[14, 124], [54, 100], [246, 190], [206, 218]], '#a87443', 5);
      g.strokeStyle = 'rgba(60,36,18,0.8)';
      g.lineWidth = 3;
      for (let k = 1; k < 13; k++) { const u = k / 13; g.beginPath(); g.moveTo(14 + 192 * u, 124 + 94 * u); g.lineTo(54 + 192 * u, 100 + 90 * u); g.stroke(); }
    }
  }
};

export interface Atlas {
  canvas: HTMLCanvasElement;
  source: (name: string) => readonly [number, number, number, number];
  /** The sprite as an image, for drawing it in the DOM. */
  url: (name: string) => string;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Draws the decks of the wooden and stone bridges at the size they have in the world. */
function bridgePainters(island: Island) {
  return island.decks.filter((d) => d.plan.id !== 'troll').map((d) => {
    const seen = d.points.map((p) => ({ x: p.x, y: p.y - p.h }));
    const pad = 60;
    const left = Math.min(...seen.map((p) => p.x)) - pad;
    const top = Math.min(...seen.map((p) => p.y)) - pad;
    const width = Math.max(...seen.map((p) => p.x)) + pad - left;
    const height = Math.max(...seen.map((p) => p.y)) + pad + ARCH_FOOT - top;
    const stone = d.plan.id === 'village';
    const paint = (g: Ctx) => {
      const path = (dy: number, from = 0, to = seen.length) => {
        g.beginPath();
        seen.slice(from, to).forEach((p, i) => (i ? g.lineTo(p.x - left, p.y - top + dy) : g.moveTo(p.x - left, p.y - top + dy)));
      };
      const line = (colour: string, w: number, dy: number) => { path(dy); g.strokeStyle = colour; g.lineWidth = w; g.stroke(); };
      const half = d.plan.width / 2;
      g.lineJoin = 'round';
      g.lineCap = 'butt';
      // One arch over each channel. The piers stand on dry land, so the raft always has a clear way through.
      const channels = channelsUnder(island, d);
      // Past the outer channels the wall sinks into the ground
      const foot = seen.map((_, i) => {
        const away = Math.max(channels[0][0] - i, i - channels[channels.length - 1][1], 0) * 8;
        return half + 14 + (ARCH_FOOT - 14) * Math.max(0, Math.min(1, (170 - away) / 90));
      });
      for (const [from, to] of channels) {
        for (let i = from; i <= to; i++) {
          const u = ((i - from) / (to - from)) * 2 - 1;
          foot[i] = half + 12 + (ARCH_FOOT - 12) * (1 - Math.sqrt(Math.max(0, 1 - u * u)));
        }
      }
      path(half - 4);
      for (let i = seen.length - 1; i >= 0; i--) g.lineTo(seen[i].x - left, seen[i].y - top + foot[i]);
      g.closePath();
      g.fillStyle = '#8b8371'; g.fill();
      g.strokeStyle = INK; g.lineWidth = 5; g.stroke();
      // Courses of stone, and the ring of wedges around each arch
      g.save();
      g.clip();
      g.strokeStyle = 'rgba(50,44,34,0.45)';
      g.lineWidth = 2;
      for (let dy = half + 12; dy < half + ARCH_FOOT; dy += 15) { path(dy); g.stroke(); }
      for (const [colour, w] of [['#4c463a', 27], ['#b0a68c', 21]] as const) {
        g.beginPath();
        seen.forEach((p, i) => {
          const [x, y] = [p.x - left, p.y - top + foot[i]];
          if (foot[i] >= half + ARCH_FOOT - 0.5) g.moveTo(x, y);
          else g.lineTo(x, y);
        });
        g.strokeStyle = colour; g.lineWidth = w; g.stroke();
      }
      g.restore();
      line(INK, d.plan.width + 8, 5);
      line(stone ? '#7a7262' : '#6d4726', d.plan.width, 5);
      line(INK, d.plan.width + 4, -2);
      line(stone ? '#c3b893' : '#b9854f', d.plan.width - 2, -2);
      // Planks or paving
      for (let i = 1; i < seen.length - 1; i += stone ? 2 : 1) {
        const [p, q] = [seen[i - 1], seen[i + 1]];
        const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
        const [nx, ny] = [(-(q.y - p.y) / len) * (half - 3), ((q.x - p.x) / len) * (half - 3)];
        g.beginPath();
        g.moveTo(seen[i].x - left + nx, seen[i].y - top - 2 + ny);
        g.lineTo(seen[i].x - left - nx, seen[i].y - top - 2 - ny);
        g.strokeStyle = stone ? 'rgba(80,70,50,0.45)' : 'rgba(70,42,20,0.7)';
        g.lineWidth = 2;
        g.stroke();
      }
      // Parapets or rails, the far one first
      for (const side of [-1, 1]) {
        const dy = side * (half - 2) - (stone ? 9 : 14);
        if (stone) {
          line(INK, 21, dy);
          line('#9c927a', 15, dy + 1);
          line('#d8ceab', 6, dy - 4);
        } else {
          for (let i = 3; i < seen.length - 2; i += 6) {
            const p = seen[i];
            poly(g, [[p.x - left - 3, p.y - top + dy - 4], [p.x - left + 3, p.y - top + dy - 4], [p.x - left + 3, p.y - top + dy + 17], [p.x - left - 3, p.y - top + dy + 17]], '#7a5029', 2);
          }
          line(INK, 9, dy);
          line('#c99a62', 5, dy);
        }
      }
    };
    return { name: `deck_${d.plan.id}`, left, top, width, height, paint };
  });
}

export async function paintAtlas(island: Island): Promise<Atlas> {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS.width;
  canvas.height = ATLAS.height;
  const g = canvas.getContext('2d')!;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const images = await Promise.all(
    Object.entries(PNG_SPRITES).map(async ([name, file]) => ({ name, image: await loadImage(`./sprites/${file}`) }))
  );
  const jobs = [
    ...bridgePainters(island).map(({ name, width, height, paint }) => ({ name, w: Math.ceil(width), h: Math.ceil(height), paint })),
    ...Object.entries(painters).map(([name, p]) => ({ name, ...p })),
    ...images.map(({ name, image }) => {
      const side = name === 'troll_bridge' ? 384 : 256;
      return { name, w: side, h: side, paint: (c: Ctx) => { if (image) c.drawImage(image, 0, 0, side, side); } };
    })
  ].sort((a, b) => b.h - a.h);
  const slots = new Map<string, { x: number; y: number; w: number; h: number }>();
  // Shelves, tallest first. The gap keeps neighbours from bleeding into each other in the smaller mip levels.
  const gap = 8;
  let [x, y, shelf] = [gap, gap, 0];
  for (const { name, w, h, paint } of jobs) {
    if (x + w + gap > ATLAS.width) [x, y, shelf] = [gap, y + shelf + gap, 0];
    if (y + h > ATLAS.height) throw new Error('The island sprites no longer fit their atlas');
    shelf = Math.max(shelf, h);
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.translate(x, y);
    paint(g);
    g.restore();
    slots.set(name, { x, y, w, h });
    x += w + gap;
  }
  const slot = (name: string) => {
    const found = slots.get(name);
    if (!found) throw new Error(`No island sprite called ${name}`);
    return found;
  };
  const urls = new Map<string, string>();
  return {
    canvas,
    source: (name) => {
      const s = slot(name);
      return [s.x / ATLAS.width, s.y / ATLAS.height, s.w / ATLAS.width, s.h / ATLAS.height];
    },
    url: (name) => {
      if (!urls.has(name)) {
        const s = slot(name);
        const one = document.createElement('canvas');
        one.width = s.w;
        one.height = s.h;
        one.getContext('2d')!.drawImage(canvas, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h);
        urls.set(name, one.toDataURL());
      }
      return urls.get(name)!;
    }
  };
}

const VARIANTS: Record<TreeKind, number> = { pine: 3, oak: 3, snow_pine: 2, bramble: 1 };

/** How far above the bottom of its picture a thing touches the ground, as a share of its height. */
const footOf = (kind: TreeKind | PropKind) => (kind === 'raft' || kind === 'jetty' || kind === 'lilies' ? 0.35 : kind === 'cave_gate' ? 0.05 : 0.09);

export interface SceneSprite extends PlacedSprite {
  name: string;
  /** Ground row, for telling what is in front of whom. Decks lie flat: -1. */
  ground: number;
}

/** Everything that stands on the island, back to front. */
export function layOutSprites(island: Island, atlas: Atlas): SceneSprite[] {
  const flat = bridgePainters(island).map(({ name, left, top, width, height }): SceneSprite => (
    { name, left, top, width, height, source: atlas.source(name), flip: false, ground: -1 }
  ));
  const troll = island.decks.find((d) => d.plan.id === 'troll')!;
  const mid = troll.points[Math.floor(troll.points.length / 2)];
  const span = 540;
  flat.push({
    name: 'troll_bridge', left: mid.x - span / 2, top: mid.y - mid.h - span * 0.47, width: span, height: span,
    source: atlas.source('troll_bridge'), flip: true, ground: -1
  });
  // River courses are laid out as seen, so their rocks are too
  for (const { rocks } of island.streams) {
    for (const { x, y, r } of rocks) {
      flat.push({ name: 'boulder', left: x - r * 1.35, top: y - r * 1.75, width: r * 2.7, height: r * 2.7, source: atlas.source('boulder'), flip: x % 2 > 1, ground: -1 });
    }
  }
  const stand = (s: Standing<TreeKind | PropKind>, name: string): SceneSprite => ({
    name, left: s.x - s.size / 2, top: s.y - s.h - s.size * (1 - footOf(s.kind)), width: s.size, height: s.size,
    source: atlas.source(name), flip: s.flip, ground: s.kind === 'jetty' ? 0 : s.y
  });
  const standing = [
    ...island.trees.map((t, i) => stand(t, `${t.kind}_${1 + Math.floor(lattice(i, 3, 91) * VARIANTS[t.kind])}`)),
    ...island.props.map((p) => stand(p, p.kind))
  ].sort((a, b) => a.ground - b.ground);
  return [...flat, ...standing];
}

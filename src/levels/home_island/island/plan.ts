/**
 * The plan of River Island, traced from the concept painting (`home_island4.jpeg`).
 *
 * Everything is in *sketch* units: x and y are where a thing is SEEN in the painting (1449 wide), and heights are
 * in the same units, so a place can be moved by looking at the picture. `buildIsland` turns this into a world.
 */

export type SketchPoint = readonly [x: number, y: number];

/** World units per sketch unit, across and up the picture (heights count as up). This is the size of the island. */
export const SCALE_X = 8.25;
export const SCALE_Y = 9.9;
/** Sketch rows above this are sky; world y starts here. */
export const SKETCH_TOP = 560;
export const SKETCH_WIDTH = 1449;
export const SKETCH_BOTTOM = 2400;
export const HORIZON = 632;

/** The waterline, clockwise from the far north-west. The harbour is the deep bite in the south. */
export const COAST: readonly SketchPoint[] = [
  [380, 815], [440, 768], [600, 745], [760, 735], [950, 745], [1130, 775], [1150, 820], [1170, 870], [1195, 915],
  [1270, 950], [1290, 1000], [1285, 1060], [1310, 1110], [1275, 1140], [1280, 1200], [1310, 1240], [1350, 1270],
  [1370, 1320], [1410, 1390], [1385, 1440], [1390, 1490], [1330, 1530], [1290, 1570], [1280, 1640], [1315, 1690],
  [1310, 1750], [1330, 1830], [1310, 1870], [1240, 1890], [1180, 1940], [1150, 1975], [1090, 1960], [1060, 1925],
  [1050, 1890], [1040, 1850], [1010, 1815], [960, 1785], [905, 1762], [870, 1758], [838, 1775], [800, 1800], [788, 1835],
  [765, 1870], [765, 1920], [785, 1965], [825, 2000], [820, 2040], [810, 2080], [770, 2110], [700, 2100],
  [650, 2130], [620, 2180], [590, 2200], [555, 2170], [535, 2130], [480, 2100], [445, 2060], [440, 2000],
  [435, 1960], [400, 1910], [350, 1890], [300, 1915], [290, 1895], [310, 1860], [300, 1800], [270, 1760],
  [225, 1740], [180, 1740], [135, 1755], [80, 1700], [110, 1660], [90, 1610], [130, 1590], [170, 1530],
  [170, 1470], [210, 1420], [190, 1385], [110, 1375], [70, 1350], [75, 1290], [100, 1240], [170, 1190],
  [180, 1120], [185, 1070], [155, 1060], [190, 1000], [185, 980], [230, 935], [320, 890], [330, 860]
];

/** Where the shore is sand; everywhere else the land ends in a cliff. */
export const BEACHES: readonly { at: SketchPoint; r: number }[] = [
  { at: [190, 1450], r: 80 }, { at: [295, 1810], r: 75 }, { at: [410, 1905], r: 55 },
  { at: [1300, 1575], r: 65 }, { at: [1275, 1160], r: 45 }
];

export const HARBOUR = { at: [905, 1870] as SketchPoint, low: 150, high: 290 };

/**
 * `spire` stands on top of the broad cone. The far side falls away `back` times faster: anything gentler than the
 * angle we look at would show behind the peak and round it off.
 */
export const PEAK = { x: 740, y: 612, h: 400, slope: 0.75, spire: 58, spireWidth: 46, back: 2.6 };

/** Spurs running down from the peak, as seen. The streams run in the valleys between them. */
export const RIDGES: readonly { line: readonly SketchPoint[]; rise: number; width: number }[] = [
  { line: [[740, 640], [712, 760], [690, 880], [672, 1010], [668, 1120], [690, 1235]], rise: 34, width: 62 },
  { line: [[760, 650], [830, 790], [885, 930], [960, 1060], [1040, 1200], [1075, 1310]], rise: 36, width: 66 },
  { line: [[770, 650], [850, 740], [960, 800], [1060, 880], [1150, 1000], [1210, 1120]], rise: 32, width: 62 },
  { line: [[710, 650], [640, 730], [550, 860], [465, 970], [400, 1090], [385, 1240]], rise: 34, width: 66 },
  { line: [[700, 660], [600, 760], [460, 860], [330, 970], [240, 1070]], rise: 30, width: 58 }
];

/** Hollows worn into the mountain above the streams. They gather the snowmelt. */
export const VALLEYS: readonly { line: readonly SketchPoint[]; depth: number; width: number }[] = [
  { line: [[742, 690], [736, 770], [744, 830], [748, 880]], depth: 30, width: 46 },
  { line: [[690, 770], [712, 815], [742, 850]], depth: 18, width: 30 },
  { line: [[806, 775], [786, 825], [752, 868]], depth: 20, width: 30 },
  { line: [[846, 900], [808, 940], [768, 965]], depth: 16, width: 28 },
  { line: [[612, 790], [596, 850], [584, 910]], depth: 26, width: 42 },
  { line: [[545, 850], [566, 890], [584, 925]], depth: 16, width: 28 }
];

/** Soft rises: the eastern pastures and the knolls. `h` is added to the ground. */
export const HILLS: readonly { at: SketchPoint; r: number; h: number }[] = [
  { at: [860, 1475], r: 105, h: 30 }, { at: [1240, 1340], r: 115, h: 34 }, { at: [1140, 1490], r: 110, h: 24 },
  { at: [1130, 1640], r: 80, h: 12 }, { at: [560, 2010], r: 110, h: 10 }, { at: [250, 1600], r: 110, h: 22 }
];

/** Level ground. A tight `blend` against higher land leaves a cliff. */
export const SHELVES: readonly { id: string; at: SketchPoint; h: number; r: number; blend: number }[] = [
  { id: 'cave_ledge', at: [684, 1360], h: 75, r: 32, blend: 10 },
  { id: 'cold_shelf', at: [872, 1082], h: 196, r: 46, blend: 26 }
];

export interface StreamPoint {
  at: SketchPoint;
  /** Left out where the water simply lies on the mountain. */
  h?: number;
  /** Strength of whitewater around this point, 0..1. */
  rapid?: number;
  /** World units, bank to bank. */
  width: number;
  /** Sketch units the water falls here; this point is the lip. */
  drop?: number;
  /**
   * For ledges on the raft's way: where the water is smooth, -1 left bank .. 1 right bank (looking downstream).
   * Rocks fill the rest of the lip. Null: no way around, the raft breaks.
   */
  gap?: number | null;
}

export interface StreamPlan {
  id: 'main' | 'west' | 'delta_west' | 'delta_mid';
  points: readonly StreamPoint[];
}

/**
 * The arms of the river. An arm that joins or leaves another starts or ends well inside it, heading the same way;
 * `buildRiverNetwork` makes them one water. Main river first.
 */
export const STREAMS: readonly StreamPlan[] = [
  {
    id: 'main',
    points: [
      { at: [749, 872], width: 3 },
      { at: [743, 893], width: 18 },
      { at: [756, 918], width: 38 },
      { at: [757, 950], width: 58 },
      { at: [774, 985], h: 234, width: 84, drop: 14, rapid: 0.6 },
      { at: [806, 1055], h: 198, width: 112 },
      { at: [826, 1120], h: 178, width: 190, drop: 6, gap: -0.35 },
      { at: [860, 1170], h: 160, width: 180 },
      { at: [872, 1210], h: 148, width: 236, drop: 74, gap: null },
      { at: [872, 1306], h: 74, width: 240 },
      { at: [850, 1342], h: 72, width: 210 },
      { at: [806, 1373], h: 70, width: 200 },
      { at: [752, 1394], h: 68, width: 186 },
      { at: [705, 1405], h: 66, width: 180, rapid: 0.4 },
      { at: [648, 1430], h: 62, width: 190 },
      { at: [630, 1472], h: 57, width: 236 },
      { at: [636, 1518], h: 51, width: 270, drop: 5, gap: 0.38 },
      { at: [618, 1562], h: 44, width: 190, rapid: 0.5 },
      { at: [614, 1604], h: 39, width: 270, drop: 5, gap: -0.38 },
      { at: [650, 1642], h: 31, width: 240 },
      { at: [720, 1652], h: 26, width: 250 },
      { at: [800, 1634], h: 19, width: 215 },
      { at: [862, 1656], h: 12, width: 205 },
      { at: [889, 1694], h: 10, width: 270, drop: 5, gap: 0.38 },
      { at: [893, 1722], h: 4, width: 240 },
      { at: [890, 1750], h: 2, width: 260 },
      { at: [884, 1815], h: 0, width: 360 }
    ]
  },
  {
    id: 'west',
    points: [
      { at: [586, 908], width: 3 },
      { at: [589, 930], width: 16 },
      { at: [574, 954], width: 26 },
      { at: [575, 982], width: 36 },
      { at: [556, 1040], h: 180, width: 54, drop: 8, rapid: 0.45 },
      { at: [532, 1115], h: 140, width: 64 },
      { at: [513, 1190], h: 113, width: 76 },
      { at: [528, 1265], h: 92, width: 84, drop: 5, rapid: 0.4 },
      { at: [556, 1345], h: 76, width: 92 },
      { at: [586, 1408], h: 66, width: 102 },
      { at: [612, 1450], h: 60, width: 112 },
      { at: [627, 1490], h: 55, width: 112 }
    ]
  },
  {
    id: 'delta_west',
    points: [
      { at: [664, 1648], h: 30, width: 120 },
      { at: [698, 1669], h: 25, width: 122 },
      { at: [724, 1708], h: 16, width: 116 },
      { at: [746, 1750], h: 7, width: 130 },
      { at: [785, 1786], h: 2, width: 170 },
      { at: [848, 1830], h: 0, width: 250 }
    ]
  },
  {
    id: 'delta_mid',
    points: [
      { at: [738, 1649], h: 24, width: 116 },
      { at: [774, 1666], h: 19, width: 112 },
      { at: [806, 1700], h: 11, width: 108 },
      { at: [832, 1740], h: 4, width: 130 },
      { at: [862, 1815], h: 0, width: 230 }
    ]
  }
];

/** The pool under the falls, wide and shallow because we look at it from the side. `rx` and `ry` are in world units. */
export const POOL = { at: [902, 1303] as SketchPoint, h: 74, rx: 450, ry: 225 };

/** How far above the first ledge the raft sets off, in world units. */
export const LESSON_LAUNCH = 560;

/**
 * Where a raft can be built or mended: the raft yard, then one place below each ledge, in the order of the river.
 * All on the side of the villages, never on the mine's side of the troll, and each small enough to see on a phone.
 */
export const CAMPS = {
  yard: { name: 'Raft yard', raft: [844, 1083], wood: [884, 1080], flower: [860, 1066], trader: [880, 1096] },
  pool: { name: 'The pool', raft: [905, 1345], wood: [936, 1350], flower: [912, 1385], trader: [874, 1378] },
  village: { name: 'Village bridge', raft: [668, 1535], wood: [690, 1515], flower: [706, 1532], trader: [698, 1556] },
  bend: { name: 'River bend', raft: [668, 1607], wood: [700, 1596], flower: [700, 1603], trader: [704, 1577] },
  delta: { name: 'The delta', raft: [925, 1712], wood: [955, 1735], flower: [962, 1688], trader: [940, 1672] }
} as const satisfies Record<string, { name: string } & Record<'raft' | 'wood' | 'flower' | 'trader', SketchPoint>>;

export type CampId = keyof typeof CAMPS;

/** Rocks in the main stream, all in the raft's way: where along it (0..1), how far across (-1 left bank .. 1 right bank), and how big. */
export const RIVER_ROCKS: readonly { at: number; across: number; r: number }[] = [
  { at: 0.16, across: 0.42, r: 13 },
  { at: 0.393, across: -0.3, r: 17 }, { at: 0.44, across: -0.05, r: 17 }, { at: 0.5, across: 0.35, r: 21 }, { at: 0.555, across: 0.35, r: 17 },
  { at: 0.655, across: -0.4, r: 15 },
  { at: 0.735, across: 0.35, r: 21 }, { at: 0.775, across: -0.05, r: 17 }, { at: 0.81, across: 0.45, r: 13 }, { at: 0.85, across: -0.15, r: 19 },
  { at: 0.94, across: 0.4, r: 17 }
];

export interface BridgePlan {
  id: 'troll' | 'village' | 'harbour';
  line: readonly SketchPoint[];
  /** Sketch units the deck rises in the middle. */
  arch: number;
  /** World units. */
  width: number;
}

export const BRIDGES: readonly BridgePlan[] = [
  { id: 'troll', line: [[706, 1429], [674, 1394]], arch: 6, width: 78 },
  { id: 'village', line: [[594, 1567], [643, 1560]], arch: 7, width: 80 },
  { id: 'harbour', line: [[742, 1806], [778, 1776], [830, 1752], [885, 1742], [926, 1748]], arch: 9, width: 64 }
];

export const ROADS: readonly (readonly SketchPoint[])[] = [
  // The lumberjacks' road: bridge, village, west clearing, harbour
  [[594, 1567], [540, 1567], [470, 1577], [418, 1592], [402, 1632], [425, 1682], [438, 1742], [480, 1802],
    [530, 1800], [580, 1772], [650, 1792], [742, 1806]],
  [[540, 1567], [536, 1622], [562, 1692], [580, 1772]],
  // To the tent on the south cape
  [[500, 1804], [476, 1852], [492, 1922], [486, 1982], [512, 2020]],
  // West quay
  [[650, 1792], [690, 1856], [732, 1880], [742, 1935], [772, 1985]],
  // East bank
  [[643, 1560], [720, 1542], [830, 1562], [912, 1592], [940, 1650], [945, 1706], [926, 1748]],
  // Up to the Troll Bridge, and the ledge behind it
  [[720, 1542], [708, 1504], [722, 1466], [706, 1429]],
  [[674, 1394], [678, 1380], [688, 1366]],
  // East quay and the pastures
  [[926, 1748], [970, 1764], [1022, 1798], [1052, 1846], [1070, 1900]],
  [[945, 1706], [1010, 1652], [1062, 1640], [1112, 1592], [1155, 1522], [1122, 1440], [1175, 1372], [1185, 1300]],
  [[1052, 1846], [1100, 1775], [1160, 1750], [1215, 1682], [1228, 1560], [1212, 1472], [1268, 1385], [1282, 1312]],
  // The mountain trail, zigzagging up to the cold shelf
  [[1122, 1440], [1062, 1390], [1010, 1368], [1048, 1318], [996, 1278], [1024, 1226], [966, 1196], [982, 1150],
    [928, 1128], [880, 1088]],
  // and on up, past the last trees, to where the river begins
  [[880, 1088], [915, 1052], [884, 1022], [932, 992], [890, 962], [918, 932], [868, 908], [830, 884], [778, 890]]
];

/**
 * The ledge that carries the first footpath on, in behind the falling water. It ends there: a way through to the
 * other side would lead around the troll.
 */
export const PASSAGE = { line: [[841, 1293], [846, 1286], [853, 1281.5], [861, 1280], [872, 1280]] as readonly SketchPoint[], h: 76, width: 60 };

/**
 * Trodden paths. `h` keeps one level; without it the path follows the ground. The first slips from the mine through
 * the trees to the west side of the falls, where the water hides a way into the caves. Nothing marks the spot.
 */
export const FOOTPATHS: readonly { line: readonly SketchPoint[]; h?: number }[] = [
  { line: [[694, 1366], [720, 1373], [742, 1358], [762, 1366], [782, 1346], [802, 1350], [816, 1330], [830, 1314], [841, 1293], [846, 1286], [853, 1281.5]], h: 76 },
  // East bank, from the Troll Bridge up to the pool
  { line: [[706, 1429], [742, 1421], [790, 1403], [838, 1382], [880, 1352], [918, 1340]] },
  // West bank, from the village up the smaller stream
  { line: [[594, 1567], [588, 1520], [592, 1482], [560, 1428], [532, 1352], [500, 1290], [490, 1236]] },
  // and down along the delta
  { line: [[594, 1567], [588, 1612], [626, 1668], [676, 1690], [704, 1740], [712, 1799]] }
];

/** Woods, as seen. `thicket` is growth too wild to push through. */
export const WOODS: readonly { at: SketchPoint; r: number; thicket?: boolean }[] = [
  { at: [480, 1690], r: 62 }, { at: [500, 1745], r: 48 }, { at: [630, 1725], r: 48 }, { at: [560, 1875], r: 78 },
  { at: [620, 1950], r: 88 }, { at: [560, 1985], r: 70 }, { at: [690, 1990], r: 70 }, { at: [700, 2060], r: 50 }, { at: [380, 1820], r: 46 },
  { at: [1160, 1800], r: 85 }, { at: [1090, 1700], r: 48 }, { at: [790, 1590], r: 42 }, { at: [870, 1610], r: 34 },
  { at: [765, 1500], r: 36 }, { at: [960, 1560], r: 46 }, { at: [1020, 1580], r: 40 }, { at: [320, 1680], r: 58 },
  { at: [460, 1500], r: 40 }, { at: [580, 1480], r: 26 }, { at: [1050, 1500], r: 46 }, { at: [1000, 1440], r: 50 },
  { at: [1250, 1780], r: 50 }, { at: [630, 1325], r: 36 },
  { at: [745, 1332], r: 34 }, { at: [792, 1318], r: 34 }, { at: [738, 1374], r: 15 }, { at: [778, 1364], r: 15 }, { at: [815, 1348], r: 12 }, { at: [610, 1250], r: 50 },
  { at: [260, 1520], r: 110, thicket: true }, { at: [180, 1630], r: 85, thicket: true },
  { at: [330, 1430], r: 85, thicket: true }, { at: [250, 1320], r: 130, thicket: true },
  // These two bands close the ways around the mountain, on either side
  { at: [240, 1180], r: 110, thicket: true }, { at: [370, 1210], r: 90, thicket: true }, { at: [455, 1160], r: 70, thicket: true },
  { at: [1230, 1160], r: 95, thicket: true }, { at: [1130, 1160], r: 85, thicket: true }, { at: [1045, 1130], r: 65, thicket: true }
];

export const CLEARINGS: readonly { at: SketchPoint; r: number }[] = [
  { at: [520, 1540], r: 62 }, { at: [440, 1450], r: 52 }, { at: [512, 2022], r: 34 }, { at: [684, 1368], r: 28 },
  { at: [872, 1082], r: 40 }, { at: [395, 1725], r: 26 }
];

export const PASTURES: readonly { at: SketchPoint; r: number }[] = [
  { at: [860, 1460], r: 110 }, { at: [1240, 1340], r: 130 }, { at: [1150, 1490], r: 110 }, { at: [1130, 1620], r: 80 }
];

export type PropKind =
  | 'cabin' | 'house_red' | 'house_blue' | 'stump' | 'logs' | 'boulder' | 'cave_gate' | 'tent' | 'stall' | 'cart'
  | 'wagon' | 'reeds' | 'lilies' | 'cottage' | 'ship' | 'boat' | 'raft' | 'jetty';

/** `size` is the drawn height in world units. `solid` is the radius nobody can walk into. */
export const PROPS: readonly { kind: PropKind; at: SketchPoint; size: number; solid?: number; flip?: boolean }[] = [
  { kind: 'cave_gate', at: [684, 1343], size: 540, solid: 96 },
  // Around the pool
  ...([[850, 1322], [936, 1330], [948, 1322], [958, 1306], [955, 1298]] as const).map((at, i) => ({ kind: 'reeds' as const, at, size: 78 + (i % 3) * 14, flip: i % 2 === 1 })),
  ...([[938, 1304], [926, 1318], [946, 1312]] as const).map((at, i) => ({ kind: 'lilies' as const, at, size: 80 - i * 8, flip: i === 1 })),
  ...([[894, 1282], [908, 1280], [952, 1290], [930, 1338]] as const).map((at, i) => ({ kind: 'boulder' as const, at, size: 50 + ((i * 2) % 3) * 22, solid: 24, flip: i % 2 === 1 })),
  // Lumberjack village
  ...([[497, 1508], [533, 1500], [505, 1545], [478, 1552], [560, 1532], [512, 1602], [556, 1606]] as const)
    .map((at, i) => ({ kind: 'cabin' as const, at, size: 172, solid: 50, flip: i % 2 === 1 })),
  { kind: 'logs', at: [470, 1510], size: 80, solid: 30 }, { kind: 'logs', at: [545, 1548], size: 70, solid: 28 },
  ...([[410, 1430], [432, 1418], [455, 1440], [425, 1455], [448, 1468], [475, 1462], [405, 1460], [470, 1435], [440, 1487]] as const)
    .map((at) => ({ kind: 'stump' as const, at, size: 44 })),
  // Fishermen and port
  ...([[1118, 1808], [990, 1752], [1008, 1772], [1036, 1802], [1066, 1838], [1000, 1722], [1035, 1752], [1072, 1790],
    [1088, 1862], [1060, 1722]] as const)
    .map((at, i) => ({ kind: (i % 3 === 1 ? 'house_blue' : 'house_red') as PropKind, at, size: 172, solid: 48, flip: i % 2 === 0 })),
  ...([[728, 1782], [702, 1822], [714, 1862], [718, 1912], [745, 1965]] as const)
    .map((at, i) => ({ kind: (i % 2 ? 'house_blue' : 'house_red') as PropKind, at, size: 172, solid: 48, flip: i % 2 === 1 })),
  { kind: 'stall', at: [972, 1700], size: 105, solid: 34 }, { kind: 'cart', at: [916, 1625], size: 95, solid: 30 },
  { kind: 'jetty', at: [985, 1850], size: 150 }, { kind: 'jetty', at: [1010, 1905], size: 150 }, { kind: 'jetty', at: [798, 1925], size: 130, flip: true },
  { kind: 'ship', at: [835, 1950], size: 420 }, { kind: 'boat', at: [842, 1862], size: 105 }, { kind: 'boat', at: [900, 1895], size: 115, flip: true },
  { kind: 'boat', at: [945, 1965], size: 115 },
  // Farm
  { kind: 'cottage', at: [1190, 1500], size: 170, solid: 52 }, { kind: 'wagon', at: [1165, 1560], size: 90, solid: 34 },
  // Start, raft yard
  { kind: 'tent', at: [530, 2022], size: 105, solid: 40 },
  { kind: 'logs', at: [890, 1062], size: 80, solid: 30 },
  ...([[650, 1352], [636, 1366], [926, 1090], [1010, 1330], [955, 1165], [675, 1500], [835, 1590], [780, 1440]] as const)
    .map((at, i) => ({ kind: 'boulder' as const, at, size: 46 + (i % 3) * 14, solid: 22, flip: i % 2 === 0 }))
];

export interface PlacePlan {
  id: string;
  name: string;
  at: SketchPoint;
}

export const PLACES = {
  tent: { name: 'Your tent', at: [508, 2032] },
  lumberjacks: { name: 'Lumberjack village', at: [520, 1572] },
  harbour: { name: 'Fishermen & port', at: [960, 1758] },
  troll_bridge: { name: 'Troll Bridge', at: [713, 1446] },
  cave: { name: 'Dwarven mine', at: [686, 1370] },
  falls: { name: 'The falls', at: [872, 1250] },
  hollow: { name: 'Behind the falls', at: [872, 1280] },
  cold_shelf: { name: 'Cold woods & raft yard', at: [872, 1090] },
  springs: { name: 'Snow springs', at: [782, 891] },
  pastures: { name: 'Pastures', at: [1185, 1420] },
  fey_woods: { name: "Tree feys' woods", at: [590, 1920] },
  north_shore: { name: 'North shore', at: [400, 880] },
  west_wilds: { name: 'Western wilds', at: [250, 1500] }
} as const satisfies Record<string, { name: string; at: SketchPoint }>;

export type PlaceId = keyof typeof PLACES;

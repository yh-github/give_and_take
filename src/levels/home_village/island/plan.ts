/**
 * The plan of River Island, traced from the concept painting (`home_island4.jpeg`).
 *
 * Everything is in *sketch* units: x and y are where a thing is SEEN in the painting (1449 wide), and heights are
 * in the same units, so a place can be moved by looking at the picture. `buildIsland` turns this into a world.
 */

export type SketchPoint = readonly [x: number, y: number];

/** World units per sketch unit, across and up the picture (heights count as up). This is the size of the island. */
export const SCALE_X = 5.5;
export const SCALE_Y = 6.6;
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

/** Soft rises: the eastern pastures and the knolls. `h` is added to the ground. */
export const HILLS: readonly { at: SketchPoint; r: number; h: number }[] = [
  { at: [860, 1475], r: 105, h: 30 }, { at: [1240, 1340], r: 115, h: 34 }, { at: [1140, 1490], r: 110, h: 24 },
  { at: [1130, 1640], r: 80, h: 12 }, { at: [560, 2010], r: 110, h: 10 }, { at: [250, 1600], r: 110, h: 22 }
];

/** Level ground. A tight `blend` against higher land leaves a cliff. */
export const SHELVES: readonly { id: string; at: SketchPoint; h: number; r: number; blend: number }[] = [
  { id: 'cave_ledge', at: [712, 1362], h: 75, r: 40, blend: 10 },
  { id: 'cold_shelf', at: [872, 1082], h: 196, r: 46, blend: 26 }
];

export interface StreamPoint {
  at: SketchPoint;
  h: number;
  /** World units, bank to bank. */
  width: number;
  /** Sketch units the water falls here; this point is the lip. */
  drop?: number;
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
      { at: [748, 812], h: 314, width: 8 },
      { at: [739, 836], h: 303, width: 12 },
      { at: [749, 862], h: 291, width: 18 },
      { at: [743, 887], h: 278, width: 26 },
      { at: [756, 914], h: 264, width: 38 },
      { at: [757, 948], h: 249, width: 58 },
      { at: [774, 985], h: 234, width: 80, drop: 14 },
      { at: [796, 1070], h: 193, width: 118 },
      { at: [806, 1135], h: 174, width: 142, drop: 6 },
      { at: [828, 1205], h: 148, width: 214, drop: 74 },
      { at: [820, 1325], h: 72, width: 370 },
      { at: [775, 1372], h: 70, width: 240 },
      { at: [705, 1405], h: 66, width: 176 },
      { at: [648, 1430], h: 62, width: 190 },
      { at: [630, 1472], h: 57, width: 236 },
      { at: [636, 1518], h: 51, width: 200, drop: 5 },
      { at: [618, 1562], h: 44, width: 170 },
      { at: [614, 1604], h: 39, width: 210, drop: 5 },
      { at: [650, 1642], h: 31, width: 240 },
      { at: [720, 1652], h: 26, width: 250 },
      { at: [800, 1634], h: 19, width: 215 },
      { at: [862, 1656], h: 12, width: 205 },
      { at: [892, 1700], h: 6, width: 215 },
      { at: [890, 1750], h: 2, width: 260 },
      { at: [884, 1815], h: 0, width: 360 }
    ]
  },
  {
    id: 'west',
    points: [
      { at: [591, 888], h: 250, width: 7 },
      { at: [581, 907], h: 241, width: 11 },
      { at: [587, 930], h: 230, width: 16 },
      { at: [571, 953], h: 218, width: 23 },
      { at: [574, 980], h: 205, width: 32 },
      { at: [556, 1040], h: 180, width: 50, drop: 8 },
      { at: [532, 1115], h: 140, width: 64 },
      { at: [513, 1190], h: 113, width: 76 },
      { at: [528, 1265], h: 92, width: 84, drop: 5 },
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

/**
 * Where the river begins: snow melts into threads of water, threads meet in brooks, brooks feed the two streams.
 * Too fine to see from afar. Each ends in the middle of the water it feeds. `width` is at the lower end.
 */
export const THREADS: readonly { line: readonly SketchPoint[]; width: number }[] = [
  // Into the main stream
  { line: [[724, 738], [731, 765], [742, 792], [748, 816]], width: 8 },
  { line: [[704, 752], [718, 760], [731, 767]], width: 4 },
  { line: [[772, 742], [766, 772], [753, 798], [748, 822]], width: 8 },
  { line: [[790, 762], [779, 768], [766, 773]], width: 4 },
  { line: [[694, 802], [714, 825], [732, 846], [748, 862]], width: 9 },
  { line: [[684, 836], [700, 836], [722, 834]], width: 5 },
  { line: [[806, 806], [788, 830], [766, 858], [744, 887]], width: 10 },
  { line: [[822, 836], [803, 846], [776, 846]], width: 5 },
  { line: [[708, 884], [722, 906], [742, 926], [758, 935]], width: 9 },
  { line: [[822, 876], [806, 908], [787, 938], [766, 958]], width: 12 },
  { line: [[838, 912], [822, 914], [803, 912]], width: 6 },
  { line: [[842, 962], [828, 1000], [808, 1028], [789, 1044]], width: 14 },
  // Into the west stream
  { line: [[562, 838], [572, 858], [586, 876], [591, 894]], width: 7 },
  { line: [[546, 850], [558, 856], [571, 857]], width: 4 },
  { line: [[624, 828], [612, 854], [597, 874], [590, 896]], width: 8 },
  { line: [[640, 852], [626, 858], [610, 857]], width: 4 },
  { line: [[540, 900], [556, 916], [572, 930], [581, 939]], width: 8 },
  { line: [[616, 924], [602, 946], [586, 962], [574, 978]], width: 10 }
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
  { id: 'troll', line: [[714, 1438], [666, 1385]], arch: 6, width: 78 },
  { id: 'village', line: [[584, 1568], [652, 1558]], arch: 7, width: 80 },
  { id: 'harbour', line: [[742, 1806], [778, 1776], [830, 1752], [885, 1742], [926, 1748]], arch: 5, width: 64 }
];

export const ROADS: readonly (readonly SketchPoint[])[] = [
  // The lumberjacks' road: bridge, village, west clearing, harbour
  [[584, 1568], [540, 1567], [470, 1577], [418, 1592], [402, 1632], [425, 1682], [438, 1742], [480, 1802],
    [530, 1800], [580, 1772], [650, 1792], [742, 1806]],
  [[540, 1567], [536, 1622], [562, 1692], [580, 1772]],
  // To the tent on the south cape
  [[500, 1804], [476, 1852], [492, 1922], [486, 1982], [512, 2020]],
  // West quay
  [[650, 1792], [690, 1856], [732, 1880], [742, 1935], [772, 1985]],
  // East bank
  [[652, 1558], [720, 1542], [830, 1562], [912, 1592], [940, 1650], [945, 1706], [926, 1748]],
  // Up to the Troll Bridge, and the ledge behind it
  [[720, 1542], [708, 1504], [722, 1470], [714, 1438]],
  [[666, 1385], [684, 1374], [708, 1360]],
  // East quay and the pastures
  [[926, 1748], [970, 1764], [1022, 1798], [1052, 1846], [1070, 1900]],
  [[945, 1706], [1010, 1652], [1062, 1640], [1112, 1592], [1155, 1522], [1122, 1440], [1175, 1372], [1185, 1300]],
  [[1052, 1846], [1100, 1775], [1160, 1750], [1215, 1682], [1228, 1560], [1212, 1472], [1268, 1385], [1282, 1312]],
  // The mountain trail, zigzagging up to the cold shelf
  [[1122, 1440], [1062, 1390], [1010, 1368], [1048, 1318], [996, 1278], [1024, 1226], [966, 1196], [982, 1150],
    [928, 1128], [880, 1088]]
];

/**
 * Trodden paths, faint enough to be missed. `h` keeps the path level. This one slips from the mine through the trees
 * to the west side of the falls, where the water hides a way into the caves.
 */
export const FOOTPATHS: readonly { line: readonly SketchPoint[]; h: number }[] = [
  { line: [[706, 1364], [736, 1361], [757, 1347], [763, 1325], [776, 1306], [796, 1291]], h: 76 }
];

/** Pines that hide that path, set by hand. */
export const SCREEN_PINES: readonly SketchPoint[] = [
  [747, 1366], [758, 1360], [768, 1349], [775, 1321], [786, 1310], [750, 1338], [769, 1299], [741, 1352]
];

/** Woods, as seen. `thicket` is growth too wild to push through. */
export const WOODS: readonly { at: SketchPoint; r: number; thicket?: boolean }[] = [
  { at: [480, 1690], r: 62 }, { at: [500, 1745], r: 48 }, { at: [630, 1725], r: 48 }, { at: [560, 1875], r: 78 },
  { at: [620, 1950], r: 88 }, { at: [560, 1985], r: 70 }, { at: [690, 1990], r: 70 }, { at: [700, 2060], r: 50 }, { at: [380, 1820], r: 46 },
  { at: [1160, 1800], r: 85 }, { at: [1090, 1700], r: 48 }, { at: [790, 1590], r: 42 }, { at: [870, 1610], r: 34 },
  { at: [765, 1500], r: 36 }, { at: [960, 1560], r: 46 }, { at: [1020, 1580], r: 40 }, { at: [320, 1680], r: 58 },
  { at: [460, 1500], r: 40 }, { at: [580, 1480], r: 26 }, { at: [1050, 1500], r: 46 }, { at: [1000, 1440], r: 50 },
  { at: [1250, 1780], r: 50 }, { at: [640, 1330], r: 40 }, { at: [768, 1318], r: 34 }, { at: [750, 1352], r: 14 }, { at: [610, 1250], r: 50 },
  { at: [260, 1520], r: 110, thicket: true }, { at: [180, 1630], r: 85, thicket: true },
  { at: [330, 1430], r: 85, thicket: true }, { at: [250, 1320], r: 130, thicket: true },
  // These two bands close the ways around the mountain, on either side
  { at: [240, 1180], r: 110, thicket: true }, { at: [370, 1210], r: 90, thicket: true }, { at: [455, 1160], r: 70, thicket: true },
  { at: [1230, 1160], r: 95, thicket: true }, { at: [1130, 1160], r: 85, thicket: true }, { at: [1045, 1130], r: 65, thicket: true }
];

export const CLEARINGS: readonly { at: SketchPoint; r: number }[] = [
  { at: [520, 1540], r: 62 }, { at: [440, 1450], r: 52 }, { at: [512, 2022], r: 34 }, { at: [706, 1366], r: 32 },
  { at: [872, 1082], r: 40 }, { at: [395, 1725], r: 26 }
];

export const PASTURES: readonly { at: SketchPoint; r: number }[] = [
  { at: [860, 1460], r: 110 }, { at: [1240, 1340], r: 130 }, { at: [1150, 1490], r: 110 }, { at: [1130, 1620], r: 80 }
];

export type PropKind =
  | 'cabin' | 'house_red' | 'house_blue' | 'stump' | 'logs' | 'boulder' | 'cave_gate' | 'tent' | 'stall' | 'cart'
  | 'wagon' | 'hollow' | 'apple_tree' | 'cottage' | 'ship' | 'boat' | 'raft' | 'jetty';

/** `size` is the drawn height in world units. `solid` is the radius nobody can walk into. */
export const PROPS: readonly { kind: PropKind; at: SketchPoint; size: number; solid?: number; flip?: boolean }[] = [
  { kind: 'cave_gate', at: [716, 1344], size: 520, solid: 92 },
  { kind: 'hollow', at: [801, 1288], size: 175 },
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
  ...([[1070, 1600], [1100, 1560], [1080, 1545], [1190, 1590]] as const).map((at) => ({ kind: 'apple_tree' as const, at, size: 135, solid: 18 })),
  // Start, raft yard
  { kind: 'tent', at: [530, 2022], size: 105, solid: 40 },
  { kind: 'raft', at: [832, 1090], size: 75 }, { kind: 'logs', at: [890, 1062], size: 80, solid: 30 },
  ...([[668, 1352], [650, 1366], [905, 1105], [1010, 1330], [955, 1165], [675, 1500], [835, 1590], [780, 1440]] as const)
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
  troll_bridge: { name: 'Troll Bridge', at: [720, 1452] },
  cave: { name: 'Dwarven mine', at: [708, 1366] },
  falls: { name: 'The falls', at: [828, 1240] },
  hollow: { name: 'Behind the falls', at: [793, 1292] },
  cold_shelf: { name: 'Cold woods & raft yard', at: [872, 1090] },
  pastures: { name: 'Pastures', at: [1185, 1420] },
  fey_woods: { name: "Tree feys' woods", at: [590, 1920] },
  north_shore: { name: 'North shore', at: [400, 880] },
  west_wilds: { name: 'Western wilds', at: [250, 1500] }
} as const satisfies Record<string, { name: string; at: SketchPoint }>;

export type PlaceId = keyof typeof PLACES;

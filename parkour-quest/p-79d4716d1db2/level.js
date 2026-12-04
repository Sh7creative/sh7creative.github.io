// =====================================================================
//  LEVEL LAYOUT — edit freely!
//  Each section is 15 rows tall (row 0 = top). Sections are joined
//  left to right; short rows are padded with empty space automatically.
//
//  Legend
//   #  ground (grass grows on top)    =  stone block
//   -  wooden plank (jump up through)  ^  spikes
//   o  S coin                          P  player start
//   g  EYEHOP    (runner — dash-bites you, 1 hit)
//   f  VAMPIE    (flyer — punch-dashes at you, 1 hit)
//   v  ROOTSHADE (living tree — sends roots along the ground, 3 hits)
//   w  STARO     (floating trickster — star shots, warps when hit, 2 hits)
//   m  MOUSELLE  (sorcerer — shadow-slash crescents, keeps her distance, 2 hits)
//   h  HOPLORD   (crowned rabbit — bouncy hops, trick dash, 3 hits)
//   x  CROSSBLADE (twin blades — spin attack, cross-cut slash, 3 hits)
//   n  GRINDER   (enforcer — stomp-slam shockwaves, crush bite, 4 hits)
//   a  ARCLIGHT  (light manipulator — light-slash crescents, light rings, 3 hits)
//   b  BURGER    (chomper — chomp lunge, sesame-seed spit, 2 hits)
//   k  CROWNED KICKER (kicks a bouncing soccer ball, 2 hits)
//   q  BLUE FISH (flying fish — wiggling lunge, bubble spit, 2 hits)
//   A  snake cannon (walk in — it fires you across a big gap)
//   R  turtle trampoline (a big bouncy pad)
//   F  magic berry (unused now: the game places one berry at random in each stage)
//   M  moving platform (slides 6 tiles to the right and back)
//   C  checkpoint                      T  tutorial sign (texts below, in order)
//   L  arena gate  (shuts when the boss fight starts)
//   X  exit gate   (opens when the boss is beaten)
//   B  boss spawn                      G  goal flag
// =====================================================================

const SIGN_TEXT = [
  "Arrows / A-D to run. SPACE / Z to jump — hold it to jump higher!",
  "Low gap ahead! While running, press DOWN / S to SLIDE. Sliding kicks enemies too.",
  "Jump at a wall, then jump again to WALL-JUMP. Bounce between the two walls to climb!",
  "SHIFT / C to DASH — it works in mid-air. X / J to punch, F / L to SHOOT!",
  "THE GATEKEEPER guards the way. Run UNDER its arch! After a Pillar Slam it kneels — stomp its screen or hit its core!",
];

// boss arena helpers (keeps the gate columns lined up)
const A  = mid => '...L' + mid.padEnd(33, '.') + 'X';
const A0 = mid => 'CT.L' + mid.padEnd(33, '.') + 'X';
const FLOOR38 = '#'.repeat(38);

const LEVEL_SECTIONS = [
  // 1 — first steps + slide tunnel
  [
    "", "", "", "", "", "",
    "..............................####......",
    "...................ooo........####......",
    "..................-----.......####......",
    "..............................####......",
    "...........o.o.o..............####......",
    "..........=======.............####......",
    "..P..T..............g....T...o.o.o.o....",
    "########################################",
    "########################################",
  ],
  // 2 — gaps and spikes
  [
    "", "", "", "", "", "",
    "...............o....................",
    "..............===.......ooo.........",
    "........o...............---.........",
    ".......===..........................",
    "..o.............................f...",
    "...........................o........",
    "..........^^........g.........=.....",
    "#####...######....####...#######....",
    "#####...######....####...#######....",
  ],
  // 3 — wall-jump shaft
  [
    "", "",
    "........#.....ooo.............",
    "........#...######............",
    "........#...##................",
    "........#...##.......o........",
    "........#...##......===.......",
    "........#...##..o.............",
    "........#...##.===............",
    "........#...##.........g......",
    "......o.....##................",
    "......o.....##................",
    "..T...o.....##..........C.....",
    "##############################",
    "##############################",
  ],
  // 4 — moving platforms over the big drop
  [
    "", "", "", "", "", "",
    ".....................o..o..o............",
    "...........f............................",
    ".................M............f.........",
    "........ooo.............................",
    "......M....................M.........ooo",
    "........................................",
    "..T.....................................",
    "#####..............................#####",
    "#####..............................#####",
  ],
  // 5 — villain gauntlet
  [
    "", "", "", "", "", "", "", "",
    "...............ooo........................",
    "..............-----.........=====.........",
    "....................f.....................",
    "..........................................",
    ".C........g.................g.....^^...g..",
    "##########################################",
    "##########################################",
  ],
  // 6 — BOSS ARENA
  [
    A(''), A(''), A(''), A(''), A(''), A(''), A(''), A(''),
    A('....----.................----'),
    A(''), A(''), A(''),
    A0('.........................B'),
    FLOOR38,
    FLOOR38,
  ],
  // 7 — goal
  [
    "", "", "", "", "", "", "", "", "", "", "", "",
    "........G.........",
    "##################",
    "##################",
  ],
];

// =====================================================================
//  STAGE 2 — LANTERN ROOFTOPS
//  Built with small helpers instead of drawn strings (rooftops have many heights):
//    building(x, width, topRow)  fills solid '#' from topRow down to the bottom
//    fill(x0, x1, y0, y1, ch)    fills a rectangle with a character
//    put(x, y, "text")           writes characters starting at (x, y)
//  New legend for stage 2:
//    S  turtle trampoline (bounce) K  crumbling tile (falls a moment after you land)
//    (villain letters g f v w m are listed at the top of this file)
//  On rooftops '#' is painted as brick buildings with tiled roofs.
// =====================================================================
function buildSection(w, fn) {
  const g = Array.from({ length: 15 }, () => Array(w).fill('.'));
  const set = (x, y, ch) => { if (x >= 0 && x < w && y >= 0 && y < 15) g[y][x] = ch; };
  const api = {
    building: (x, bw, top, ch = '#') => { for (let i = x; i < x + bw; i++) for (let y = top; y < 15; y++) set(i, y, ch); },
    fill: (x0, x1, y0, y1, ch) => { for (let i = x0; i <= x1; i++) for (let y = y0; y <= y1; y++) set(i, y, ch); },
    put: (x, y, str) => { [...str].forEach((ch, i) => set(x + i, y, ch)); },
  };
  fn(api);
  return g.map(r => r.join(''));
}

const STAGE2_SIGNS = [
  "Welcome to Lantern Rooftops! Land on the TURTLE to bounce up to the high roofs.",
  "Cracked tiles CRUMBLE a moment after you land on them — keep moving!",
  "Chimney climb! Wall-jump between the chimney and the clocktower wall.",
  "THE OVERLORD waits on the clocktower. JUMP his Tentacle Strike — while his tentacle is stuck, hit him!",
];

const STAGE2_SECTIONS = [
  // 1 — first roofs, springs and a crumbling bridge
  buildSection(44, ({ building, put }) => {
    building(0, 12, 10); put(2, 9, 'P'); put(5, 9, 'T'); put(10, 9, 'S');
    put(10, 7, 'o'); put(10, 5, 'o'); put(11, 3, 'oo');
    building(14, 8, 5); put(18, 4, 'm'); put(15, 4, 'o');
    building(24, 6, 8); put(26, 7, 'T');
    put(30, 8, 'KKKKKK'); put(31, 6, 'oooo');
    building(36, 8, 8); put(40, 4, 'w');
  }),
  // 2 — clothesline planks over the street, then a spring up
  buildSection(40, ({ building, put }) => {
    building(0, 5, 9);
    put(7, 8, '---'); put(13, 7, '---'); put(19, 8, '---');
    put(8, 6, 'o'); put(14, 5, 'oo'); put(20, 6, 'o');
    put(11, 4, 'w'); put(17, 3, 'w');
    building(25, 7, 10); put(30, 9, 'S'); put(31, 4, 'ooo');
    building(34, 6, 6);
  }),
  // 3 — down to the street, crumbling steps, chimney wall-jump up the clocktower
  buildSection(42, ({ building, fill, put }) => {
    building(0, 6, 6);
    building(6, 24, 12); put(8, 11, 'T');
    put(13, 9, 'KK'); put(17, 7, 'KK'); put(13, 8, 'oo'); put(17, 6, 'oo'); put(21, 5, 'o');
    put(12, 11, 'm'); put(22, 11, 'm');
    fill(27, 27, 3, 9, '=');           // stone chimney
    building(30, 3, 3); put(30, 2, 'ooo'); // clocktower wall
    building(35, 7, 8); put(37, 5, 'w');
  }),
  // 4 — checkpoint, spring launch, crumbling bridge, grunt
  buildSection(38, ({ building, put }) => {
    building(0, 8, 8); put(2, 7, 'C');
    building(10, 4, 12); put(12, 11, 'S'); put(12, 8, 'o'); put(12, 6, 'o');
    building(16, 5, 6); put(17, 5, 'o');
    put(21, 6, 'KKKKK'); put(21, 4, 'ooooo');
    put(19, 2, 'w'); put(25, 3, 'w');
    building(26, 12, 7); put(31, 6, 'm');
  }),
  // 5 — BOSS ARENA: the clocktower roof
  buildSection(38, ({ building, fill, put }) => {
    fill(3, 3, 0, 12, 'L'); fill(37, 37, 0, 12, 'X');
    building(0, 38, 13);
    put(0, 12, 'CT');
    put(8, 9, '----'); put(26, 9, '----'); put(16, 6, '------');
    put(6, 12, 'S'); put(31, 12, 'S');
    put(20, 4, 'B');
  }),
  // 6 — goal
  buildSection(18, ({ building, put }) => { building(0, 18, 13); put(8, 12, 'G'); }),
];

// =====================================================================
//  STAGE 3 — STORM PEAKS (boss: ZIGVOLT)
//  New letters:
//    Z  zap barrier emitter (electric beam up to 4 tiles tall, switches ON/OFF — cross when it's dark)
//    V  rising platform (moves UP 5 tiles and back down)
//  On this stage '#' is painted as storm-rock with glowing crystals.
// =====================================================================
const STAGE3_SIGNS = [
  "Welcome to Storm Peaks! ZAP BARRIERS switch on and off — cross when they go dark.",
  "Ride the rising stone platforms up and over the chasm.",
  "A corridor full of zap barriers — watch the flicker, then run or DASH through the gap!",
  "Rock chimney ahead: wall-jump between the two pillars to climb.",
  "ZIGVOLT rules the storm. When he crashes after a dash he's dazed — strike! Watch the sky for lightning.",
];
const STAGE3_SECTIONS = [
  // 1 — first zap barriers on the cliffs
  buildSection(40, ({ building, put }) => {
    building(0, 12, 10); put(2, 9, 'P'); put(5, 9, 'T'); put(9, 9, 'Z'); put(8, 6, 'ooo');
    building(14, 6, 8); put(16, 7, 'h');
    building(23, 5, 6); put(25, 5, 'Z'); put(24, 3, 'o'); put(26, 3, 'o');
    building(30, 10, 9); put(34, 8, 'h'); put(31, 6, 'oo');
  }),
  // 2 — rising platforms over the chasm
  buildSection(40, ({ building, put }) => {
    building(0, 4, 9); put(2, 8, 'T');
    put(6, 10, 'V'); put(7, 7, 'o'); put(7, 5, 'o');
    building(10, 3, 5); put(11, 4, 'o');
    put(14, 10, 'V'); put(15, 6, 'oo');
    put(19, 6, 'M'); put(22, 4, 'ooo');
    put(12, 2, 'a'); put(26, 3, 'a');
    building(30, 10, 7); put(35, 6, 'h');
  }),
  // 3 — the zap corridor (ceiling of rock, barriers with different timing)
  buildSection(42, ({ building, fill, put }) => {
    building(0, 42, 12); fill(4, 39, 0, 7, '#');
    put(1, 11, 'C'); put(3, 11, 'T');
    put(9, 11, 'Z'); put(16, 11, 'Z'); put(23, 11, 'Z'); put(31, 11, 'Z');
    put(12, 10, 'ooo'); put(19, 10, 'ooo'); put(27, 10, 'ooo');
    put(36, 9, 'a');
  }),
  // 4 — rock chimney climb, then the storm ledges
  buildSection(40, ({ building, fill, put }) => {
    building(0, 13, 12); put(2, 11, 'T');
    fill(8, 9, 3, 9, '#');            // left pillar (walk under it into the chimney)
    building(13, 6, 4);               // right pillar + ledge on top
    put(10, 8, 'o'); put(11, 6, 'o'); put(10, 4, 'o');
    building(22, 8, 8); put(24, 7, 'C'); put(27, 7, 'h'); put(26, 4, 'a');
    building(32, 8, 10); put(35, 9, 'h');
  }),
  // 5 — BOSS ARENA: the storm summit
  buildSection(38, ({ building, fill, put }) => {
    fill(3, 3, 0, 12, 'L'); fill(37, 37, 0, 12, 'X');
    building(0, 38, 13);
    put(0, 12, 'CT');
    put(7, 9, '----'); put(27, 9, '----'); put(15, 6, '--------');
    put(5, 12, 'S'); put(32, 12, 'S');
    put(19, 5, 'B');
  }),
  // 6 — goal
  buildSection(18, ({ building, put }) => { building(0, 18, 13); put(8, 12, 'G'); }),
];

// =====================================================================
//  STAGE 4 — EMBER DEPTHS (boss: THE FLARESHADE)
//  New letters:
//    ~  lava (burns you and bounces you back up — fill pits with it)
//    J  flame geyser (bubbles as a warning, then erupts up to 4 tiles high)
//  On this stage '#' is painted as basalt with glowing cracks.
// =====================================================================
const STAGE4_SIGNS = [
  "Welcome to Ember Depths! LAVA burns you and bounces you back up — don't fall in!",
  "Flame GEYSERS bubble before they erupt. Cross between bursts.",
  "Geyser alley! Time your run — or double-jump right over the flames.",
  "Ride the rising platforms up and out of the lava shaft.",
  "THE FLARESHADE burns here. After its INFERNO WAVE it's exhausted — strike!",
];
const STAGE4_SECTIONS = [
  // 1 — first lava pools, a geyser, a crumbling bridge
  buildSection(40, ({ building, fill, put }) => {
    fill(10, 15, 13, 14, '~'); fill(24, 28, 13, 14, '~');
    building(0, 10, 11); put(2, 10, 'P'); put(5, 10, 'T');
    put(11, 8, 'ooo');
    building(16, 8, 11); put(19, 10, 'J');
    put(24, 11, 'KKKKK'); put(25, 9, 'ooo');
    building(29, 11, 10); put(34, 9, 'n');
  }),
  // 2 — the lava lake: moving platforms and a geyser on a pillar
  buildSection(40, ({ building, fill, put }) => {
    fill(4, 31, 13, 14, '~');
    building(0, 4, 10); put(2, 9, 'T');
    put(6, 9, 'M'); put(9, 6, 'ooo');
    building(17, 3, 8); put(18, 7, 'J');
    put(21, 8, 'M'); put(24, 5, 'ooo');
    put(12, 3, 'x'); put(27, 3, 'x');
    building(32, 8, 9); put(36, 8, 'n');
  }),
  // 3 — geyser alley with small lava pools
  buildSection(42, ({ building, fill, put }) => {
    building(0, 42, 12);
    fill(11, 12, 12, 14, '~'); fill(25, 26, 12, 14, '~');
    put(1, 11, 'C'); put(3, 11, 'T');
    put(8, 11, 'J'); put(16, 11, 'J'); put(21, 11, 'J'); put(30, 11, 'J');
    put(11, 9, 'oo'); put(25, 9, 'oo'); put(18, 8, 'o');
    put(34, 11, 'n'); put(38, 8, 'x');
  }),
  // 4 — the lava shaft: rising platforms up to a high ledge
  buildSection(40, ({ building, fill, put }) => {
    fill(6, 29, 13, 14, '~');
    building(0, 6, 12); put(2, 11, 'T');
    put(8, 11, 'V'); put(9, 7, 'o');
    building(13, 3, 6); put(14, 5, 'o');
    put(18, 11, 'V'); put(19, 7, 'o');
    building(23, 4, 5); put(24, 4, 'C');
    building(30, 10, 10); put(34, 9, 'n'); put(36, 5, 'x');
  }),
  // 5 — BOSS ARENA: the heart of the volcano
  buildSection(38, ({ building, fill, put }) => {
    fill(3, 3, 0, 12, 'L'); fill(37, 37, 0, 12, 'X');
    building(0, 38, 13);
    put(0, 12, 'CT');
    put(7, 9, '----'); put(27, 9, '----'); put(15, 6, '--------');
    put(5, 12, 'S'); put(32, 12, 'S');
    put(19, 5, 'B');
  }),
  // 6 — goal
  buildSection(18, ({ building, put }) => { building(0, 18, 13); put(8, 12, 'G'); }),
];

// =====================================================================
//  STAGE 5 — MOONLIT WOODS (boss: BARON VOLTCROW)
//  New letters:
//    D  moon-stone (group 1)   E  moon-stone (group 2)
//       The two groups take turns: one is solid while the other has vanished.
//       They flicker just before switching. Trampolines (S) are turtles here too.
//  Villains on this stage: ROOTSHADE (v) and BLUE FISH (q).
// =====================================================================
const STAGE5_SIGNS = [
  "Welcome to the Moonlit Woods! MOON-STONES appear and vanish in turns — they flicker right before they switch.",
  "A crumbling bridge, then moon-stone steps up into the trees. Time your jumps!",
  "Giant trees! Wall-jump between the trunks to climb — and jump over ROOTSHADE's roots.",
  "BARON VOLTCROW guards the woods. Dodge his dive — he's dazed when he hits the ground!",
];
const STAGE5_SECTIONS = [
  // 1 — first moon-stones over a pit, a mushroom spring up to the branches
  buildSection(40, ({ building, put }) => {
    building(0, 10, 11); put(2, 10, 'P'); put(5, 10, 'T');
    put(11, 10, 'DD'); put(14, 9, 'EE'); put(11, 8, 'oo'); put(14, 7, 'oo');
    building(17, 9, 11); put(22, 10, 'v'); put(25, 10, 'S'); put(25, 7, 'o'); put(25, 5, 'o');
    building(28, 12, 6); put(33, 3, 'q'); put(30, 5, 'ooo');
  }),
  // 2 — crumbling bridge, then moon-stone steps up into the trees
  buildSection(40, ({ building, put }) => {
    building(0, 6, 9); put(1, 8, 'C'); put(3, 8, 'T');
    put(7, 9, 'KKKK'); put(8, 7, 'ooo');
    put(13, 8, 'DD'); put(16, 7, 'EE'); put(19, 6, 'DD'); put(22, 5, 'EE');
    put(16, 5, 'o'); put(19, 4, 'o'); put(22, 3, 'o');
    put(25, 7, 'M'); put(28, 4, 'ooo');
    put(15, 3, 'q'); put(30, 2, 'q');
    building(34, 6, 8);
  }),
  // 3 — giant tree trunks (wall-jump), roots on the forest floor
  buildSection(42, ({ building, fill, put }) => {
    building(0, 42, 12); put(1, 11, 'C'); put(3, 11, 'T');
    fill(10, 11, 3, 9, '#');          // left trunk (walk under it)
    building(15, 3, 4);               // right trunk with a branch on top
    put(13, 8, 'o'); put(12, 6, 'o'); put(13, 4, 'o'); put(15, 3, 'ooo');
    put(20, 6, 'EE'); put(24, 5, 'DD'); put(20, 4, 'oo'); put(24, 3, 'oo');
    put(28, 11, 'v'); put(37, 11, 'v'); put(32, 6, 'q');
  }),
  // 4 — mushroom spring up to the canopy, moving platform, checkpoint
  buildSection(40, ({ building, put }) => {
    building(0, 10, 12); put(6, 11, 'S'); put(6, 8, 'o'); put(6, 6, 'o');
    building(10, 6, 6); put(12, 5, 'oo');
    put(16, 6, 'M'); put(19, 3, 'ooo'); put(20, 2, 'q');
    building(26, 6, 8); put(27, 7, 'C'); put(30, 7, 'v');
    building(34, 6, 10);
  }),
  // 5 — BOSS ARENA: the moonlit clearing
  buildSection(38, ({ building, fill, put }) => {
    fill(3, 3, 0, 12, 'L'); fill(37, 37, 0, 12, 'X');
    building(0, 38, 13);
    put(0, 12, 'CT');
    put(8, 9, '----'); put(26, 9, '----'); put(16, 6, '------');
    put(6, 12, 'S'); put(31, 12, 'S');
    put(20, 4, 'B');
  }),
  // 6 — goal
  buildSection(18, ({ building, put }) => { building(0, 18, 13); put(8, 12, 'G'); }),
];

// =====================================================================
//  STAGE 6 — RUST WORKS (boss: WARLORD GRIMHOWL)
//  New letters:
//    >  conveyor belt moving RIGHT     <  conveyor belt moving LEFT   (both are solid floor)
//    Y  crusher: hangs at this tile and slams down to the floor below (it shakes before slamming)
//  Villains on this stage: BURGER (b) and STARO (w).
// =====================================================================
const STAGE6_SIGNS = [
  "Welcome to the Rust Works! CONVEYOR BELTS carry you along — run against them, or ride them.",
  "CRUSHERS slam down from the ceiling. They shake first — run under while they're up!",
  "Moving platforms and crumbling girders over the furnace pit. Keep moving!",
  "WARLORD GRIMHOWL rules this factory. Make him charge into a wall — then strike while he's dazed!",
];
const STAGE6_SECTIONS = [
  // 1 — first conveyor belts and a crusher
  buildSection(40, ({ building, put }) => {
    building(0, 10, 11); put(2, 10, 'P'); put(5, 10, 'T');
    building(10, 12, 11); put(10, 11, '>>>>>>>>>>>>'); put(16, 5, 'Y'); put(12, 8, 'ooo');
    put(20, 5, 'w');
    building(25, 15, 10); put(28, 10, '<<<<<<<<'); put(29, 7, 'oooo'); put(37, 9, 'b');
  }),
  // 2 — the crusher corridor (rock ceiling, crushers with different timings)
  buildSection(40, ({ building, fill, put }) => {
    building(0, 40, 12); fill(3, 37, 0, 5, '#');
    put(1, 11, 'C'); put(3, 11, 'T');
    put(9, 6, 'Y'); put(17, 6, 'Y'); put(25, 6, 'Y'); put(32, 6, 'Y');
    put(12, 12, '>>>>'); put(28, 12, '<<<<');
    put(13, 9, 'oo'); put(21, 9, 'oo'); put(29, 9, 'oo');
    put(21, 8, 'w');
  }),
  // 3 — the furnace pit: moving platforms, a belt pillar, crumbling girders
  buildSection(42, ({ building, put }) => {
    building(0, 6, 10); put(2, 9, 'T');
    put(8, 9, 'M'); put(10, 6, 'ooo');
    building(18, 3, 8); put(18, 8, '<<<');
    put(22, 7, 'M'); put(25, 4, 'ooo');
    put(32, 8, 'KKK'); put(32, 6, 'ooo');
    put(14, 3, 'w'); put(27, 2, 'w');
    building(35, 7, 9); put(37, 8, 'C');
  }),
  // 4 — smokestack climb (wall-jump), then the belt deck
  buildSection(40, ({ building, fill, put }) => {
    building(0, 12, 12);
    fill(5, 6, 2, 9, '#');            // left smokestack (walk under it)
    building(10, 3, 3);               // right smokestack, a ledge on top
    put(8, 8, 'o'); put(7, 6, 'o'); put(8, 4, 'o'); put(10, 2, 'ooo');
    building(16, 8, 7); put(16, 7, '>>>>>>>>'); put(20, 6, 'b');
    building(27, 13, 10); put(29, 9, 'C'); put(34, 5, 'w'); put(33, 9, 'b');
  }),
  // 5 — BOSS ARENA: the furnace floor
  buildSection(38, ({ building, fill, put }) => {
    fill(3, 3, 0, 12, 'L'); fill(37, 37, 0, 12, 'X');
    building(0, 38, 13);
    put(0, 12, 'CT');
    put(8, 9, '----'); put(26, 9, '----');
    put(29, 12, 'B');
  }),
  // 6 — goal
  buildSection(18, ({ building, put }) => { building(0, 18, 13); put(8, 12, 'G'); }),
];

// =====================================================================
//  STAGE 7 — FROST SUMMIT (boss: KING CRYOSHELL)
//  New letters:
//    I  ice (solid, but slippery — you slide when you stop)
//    U  icicle: hangs here, shakes, then drops when you run underneath (grows back later)
//  Villains on this stage: CROWNED KICKER (k) and STARO (w).
// =====================================================================
const STAGE7_SIGNS = [
  "Welcome to Frost Summit! ICE is slippery — you keep sliding when you stop, so slow down early.",
  "ICICLES hang from the cave roof. They shake, then drop when you run underneath — keep moving!",
  "Moving platforms and crumbling ice over the crevasse. Careful on the slippery ice pillar!",
  "KING CRYOSHELL rules the summit. Jump his Shell Spin — when he stops he's dizzy. Strike!",
];
const STAGE7_SECTIONS = [
  // 1 — first ice, a slide toward the edge, icicles under an overhang
  buildSection(40, ({ building, fill, put }) => {
    building(0, 10, 11); put(2, 10, 'P'); put(5, 10, 'T');
    building(10, 12, 11); put(10, 11, 'IIIIIIIIIIII'); put(13, 8, 'ooo');
    put(19, 5, 'w');
    building(25, 15, 10); fill(26, 34, 3, 5, '#'); put(28, 6, 'U'); put(32, 6, 'U');
    put(29, 8, 'oo'); put(37, 9, 'k');
  }),
  // 2 — ice cave: a roof full of icicles, icy patches on the floor
  buildSection(40, ({ building, fill, put }) => {
    building(0, 40, 12); fill(3, 37, 0, 5, '#');
    put(1, 11, 'C'); put(3, 11, 'T');
    for (const x of [8, 12, 16, 20, 24, 28, 32]) put(x, 6, 'U');
    put(10, 12, 'IIIIII'); put(24, 12, 'IIIIII');
    put(13, 9, 'oo'); put(21, 9, 'oo'); put(29, 9, 'oo');
    put(18, 11, 'k'); put(26, 8, 'w');
  }),
  // 3 — the crevasse: moving platforms, an ice pillar, crumbling ice
  buildSection(42, ({ building, put }) => {
    building(0, 6, 10); put(2, 9, 'T');
    put(8, 9, 'M'); put(10, 6, 'ooo');
    building(18, 3, 8); put(18, 8, 'III');
    put(22, 7, 'M'); put(25, 4, 'ooo');
    put(32, 8, 'KKK'); put(32, 6, 'ooo');
    put(14, 3, 'w'); put(27, 2, 'w');
    building(35, 7, 9); put(37, 8, 'C');
  }),
  // 4 — ice-cliff wall-jump, then an icy ledge with icicles
  buildSection(40, ({ building, fill, put }) => {
    building(0, 12, 12);
    fill(5, 6, 2, 9, '#');            // left ice cliff (walk under it)
    building(10, 3, 3);               // right ice cliff, a ledge on top
    put(8, 8, 'o'); put(7, 6, 'o'); put(8, 4, 'o'); put(10, 2, 'ooo');
    building(16, 8, 7); put(16, 7, 'IIIIIIII'); put(20, 6, 'k');
    building(27, 13, 10); fill(28, 38, 3, 4, '#'); put(31, 5, 'U'); put(35, 5, 'U');
    put(29, 9, 'C'); put(33, 9, 'k'); put(34, 7, 'oo');
  }),
  // 5 — BOSS ARENA: the icy summit (the floor is ice!)
  buildSection(38, ({ building, fill, put }) => {
    fill(3, 3, 0, 12, 'L'); fill(37, 37, 0, 12, 'X');
    building(0, 38, 13); put(4, 13, 'I'.repeat(33));
    put(0, 12, 'CT');
    put(8, 9, '----'); put(26, 9, '----');
    put(20, 12, 'B');
  }),
  // 6 — goal
  buildSection(18, ({ building, put }) => { building(0, 18, 13); put(8, 12, 'G'); }),
];

// =====================================================================
//  STAGE 8 — NIGHT CARNIVAL (boss: SNAKE VEVEMOREA, a two-headed cobra)
//  Villains on this stage (both the user's ideas): POPCORN (p) — dashes, and its eyeless snake hands lash out up close —
//  and the HEDGEHOG (e), which curls into a spiky ball and rolls at you (don't stomp it while it's curled up!).
//  Plus a trick: the BERRY MIMIC (r) looks like a magic berry until you get close — then it's a monster!
//  '#' is painted as purple boardwalk boards under striped awnings; '-' planks are booth counters.
// =====================================================================
const STAGE8_SIGNS = [
  "Welcome to the Night Carnival! POPCORN villains crouch, then DASH at you — jump over them, or stomp their fluffy heads!",
  "Careful up close: a popcorn's hands are SNAKES that lash out. HEDGEHOGS curl up and roll at you — their spikes hurt, so hit them when they stop!",
  "Moving platforms over the dark midway. Cracked boards crumble. And careful: not every BERRY here is a berry... a fake one BLINKS!",
  "SNAKE VEVEMOREA, the two-headed cobra! Jump her LOW strike, stay down for the HIGH one. When her Coil Dash hits the wall she's dizzy — strike! Stomp her little snakes!",
];
const STAGE8_SECTIONS = [
  // 1 — the carnival gate, the first popcorn
  buildSection(40, ({ building, put }) => {
    building(0, 10, 11); put(2, 10, 'P'); put(5, 10, 'T');
    building(10, 12, 11); put(13, 8, 'ooo'); put(19, 10, 'p');
    put(16, 10, 'e');
    building(25, 15, 10); put(28, 6, '----'); put(29, 5, 'oo'); put(37, 9, 'p'); put(33, 8, 'r');
  }),
  // 2 — the midway: booth counters to jump on, popcorns below, candy clouds above
  buildSection(40, ({ building, put }) => {
    building(0, 40, 12);
    put(1, 11, 'C'); put(3, 11, 'T');
    put(8, 8, '-----'); put(20, 7, '-----'); put(31, 8, '-----');
    put(9, 7, 'ooo'); put(21, 6, 'ooo'); put(32, 7, 'ooo');
    put(15, 11, 'p'); put(27, 11, 'p'); put(22, 5, 'r');
    put(11, 11, 'e'); put(34, 11, 'e');
  }),
  // 3 — the dark gap: moving platforms, a booth roof, crumbling boards
  buildSection(42, ({ building, put }) => {
    building(0, 6, 10); put(2, 9, 'T');
    put(8, 9, 'M'); put(10, 6, 'ooo');
    building(18, 3, 8);
    put(22, 7, 'M'); put(25, 4, 'ooo');
    put(32, 8, 'KKK'); put(32, 6, 'ooo');
    put(19, 7, 'e');
    building(35, 7, 9); put(37, 8, 'C'); put(40, 8, 'e');
  }),
  // 4 — turtle up to the high stage, then down to the popcorn stands
  buildSection(40, ({ building, put }) => {
    building(0, 12, 12); put(6, 11, 'S'); put(6, 8, 'o'); put(6, 6, 'o'); put(6, 4, 'o');
    building(12, 10, 5); put(15, 3, 'ooo'); put(19, 4, 'p'); put(13, 3, 'r');
    building(24, 16, 10); put(26, 9, 'C'); put(33, 9, 'p'); put(29, 9, 'e'); put(35, 7, 'oo');
  }),
  // 5 — BOSS ARENA: the big top
  buildSection(38, ({ building, fill, put }) => {
    fill(3, 3, 0, 12, 'L'); fill(37, 37, 0, 12, 'X');
    building(0, 38, 13);
    put(0, 12, 'CT');
    put(8, 9, '----'); put(26, 9, '----');
    put(20, 12, 'B');
  }),
  // 6 — goal
  buildSection(18, ({ building, put }) => { building(0, 18, 13); put(8, 12, 'G'); }),
];

// =====================================================================
//  HELPER SECTIONS (the user's 2026-12-03 sheets) — slotted in just before each boss arena
//    TURTLE: a cliff too tall to jump — bounce on the turtle trampoline
//    (the magic berry is placed at random by placeBerry() in game.js, never in these sections)
//    CANNON: a gap too wide to jump — walk into the snake cannon and it fires you across
// =====================================================================
const TURTLE_SECTION = sign => buildSection(24, ({ building, put }) => {
  building(0, 10, 12); put(5, 11, 'R'); if (sign) put(1, 11, 'T');
  put(5, 8, 'o'); put(5, 6, 'o'); put(5, 4, 'o');
  building(10, 12, 3); put(18, 2, 'oo');
  building(22, 2, 13);
});
const CANNON_SECTION = (sign, berry) => buildSection(34, ({ building, put }) => {
  building(0, 9, 12); put(1, 11, 'C'); if (sign) put(2, 11, 'T'); put(4, 11, 'A');
  put(10, 5, 'o'); put(13, 2, 'o'); put(16, 1, 'o'); put(19, 1, 'o'); put(23, 2, 'o'); put(27, 6, 'o');
  building(28, 6, 12);
});
// put the helper sections in front of the boss arena (the last two sections are always arena + goal)
const withHelpers = (secs, ...extra) => Object.assign([...secs.slice(0, -2), ...extra, ...secs.slice(-2)], { helpers: extra.length });
SIGN_TEXT.splice(SIGN_TEXT.length - 1, 0,
  'A TURTLE TRAMPOLINE! Land on it to bounce way up the cliff!',
  'A SNAKE CANNON! Walk into it and it fires you right across the gap. Collect the S coins on the way!');

// =====================================================================
//  STAGE LIST — the game plays these in order
// =====================================================================
const STAGES = [
  { name: 'Sunny Meadows', theme: 'meadow', boss: 'gatekeeper', sections: withHelpers(LEVEL_SECTIONS, TURTLE_SECTION(true), CANNON_SECTION(true, false)), signs: SIGN_TEXT },
  { name: 'Lantern Rooftops', theme: 'dusk', boss: 'overlord', sections: withHelpers(STAGE2_SECTIONS, TURTLE_SECTION()), signs: STAGE2_SIGNS },
  { name: 'Storm Peaks', theme: 'storm', boss: 'zigvolt', sections: withHelpers(STAGE3_SECTIONS, CANNON_SECTION(false, true)), signs: STAGE3_SIGNS },
  { name: 'Ember Depths', theme: 'volcano', boss: 'flareshade', sections: withHelpers(STAGE4_SECTIONS, TURTLE_SECTION()), signs: STAGE4_SIGNS },
  { name: 'Moonlit Woods', theme: 'night', boss: 'voltcrow', sections: withHelpers(STAGE5_SECTIONS, CANNON_SECTION(false, true)), signs: STAGE5_SIGNS },
  { name: 'Rust Works', theme: 'factory', boss: 'grimhowl', sections: withHelpers(STAGE6_SECTIONS, TURTLE_SECTION()), signs: STAGE6_SIGNS },
  { name: 'Frost Summit', theme: 'snow', boss: 'cryoshell', sections: withHelpers(STAGE7_SECTIONS, CANNON_SECTION(false, true)), signs: STAGE7_SIGNS },
  { name: 'Night Carnival', theme: 'carnival', boss: 'vevemorea', sections: withHelpers(STAGE8_SECTIONS, TURTLE_SECTION()), signs: STAGE8_SIGNS },
];

// Greyhook Isle — data tables. Mara the tide-keeper must survive 7 days on a tidal
// island and be rescued at dawn of day 8. Every number here is a design decision:
// 7 days, 5 phases a day, 12 crafts, 3 night raiders.

export const CANVAS_W = 1280;
export const CANVAS_H = 480;
export const STEP = 1 / 60;

/** A game day, in real seconds. 7 days to survive; rescue at dawn of day 8. */
export const DAY_LENGTH = 90;
export const WIN_DAY = 8;

/** Island: an ellipse of land in a sea. Everything walkable sits inside it. */
export const ISLAND = { cx: 640, cy: 252, rx: 545, ry: 178 };
export const CAMP = { x: 640, y: 252 };

export const PLAYER = {
  radius: 13,
  speed: 178,
  attackCooldown: 0.45,
  attackRange: 46,
  attackDamage: 5,
  gatherRange: 52,
  interactRange: 56,
  invulnerable: 0.9,
};

/** The five phases of a day, as fractions of the day. */
export const PHASES = [
  { id: 'dawn', label: 'Dawn', from: 0.0, to: 0.12 },
  { id: 'morning', label: 'Morning', from: 0.12, to: 0.4 },
  { id: 'afternoon', label: 'Afternoon', from: 0.4, to: 0.68 },
  { id: 'dusk', label: 'Dusk', from: 0.68, to: 0.84 },
  { id: 'night', label: 'Night', from: 0.84, to: 1.0 },
];

export function phaseAt(t) {
  for (const p of PHASES) if (t >= p.from && t < p.to) return p;
  return PHASES[4];
}

/** Gatherable resources. */
export const RESOURCES = {
  wood: { label: 'Driftwood', short: 'Wood', color: '#b98a4e', icon: '🪵' },
  stone: { label: 'Stone', short: 'Stone', color: '#9aa3ad', icon: '🪨' },
  kelp: { label: 'Kelp', short: 'Kelp', color: '#3f9e57', icon: '🌿' },
  shellfish: { label: 'Shellfish', short: 'Shells', color: '#e8a2b4', icon: '🐚' },
  water: { label: 'Spring water', short: 'Water', color: '#5fb7e8', icon: '💧' },
  fish: { label: 'Fish', short: 'Fish', color: '#e8c85f', icon: '🐟' },
};
export const RESOURCE_ORDER = ['wood', 'stone', 'kelp', 'shellfish', 'water', 'fish'];

/** Food values: hunger restored (and health where noted). */
export const FOODS = {
  shellfish: { hunger: 12, health: 0, label: 'Raw shellfish' },
  roasted: { hunger: 30, health: 2, label: 'Roast shellfish' },
  grilled: { hunger: 45, health: 5, label: 'Grilled fish' },
  dried: { hunger: 40, health: 4, label: 'Dried fish' },
  stew: { hunger: 60, health: 10, label: 'Tide stew' },
  kelp: { hunger: 6, health: 0, label: 'Raw kelp' },
};

/**
 * The 12 crafts: 6 structures built at plots around the camp, 6 items carried.
 * key is the craft-menu key; cost is paid from the inventory.
 */
export const CRAFTS = [
  { id: 'campfire', kind: 'structure', key: '1', name: 'Campfire', cost: { wood: 2, stone: 1 },
    blurb: 'Cook food, warm light, slow healing nearby' },
  { id: 'fishtrap', kind: 'structure', key: '2', name: 'Fish trap', cost: { wood: 2, kelp: 2 },
    blurb: 'Catches 1 fish every 22s (holds 3)' },
  { id: 'shelter', kind: 'structure', key: '3', name: 'Shell shelter', cost: { wood: 4, stone: 2 },
    blurb: 'Rest once a day: +25 health' },
  { id: 'barrel', kind: 'structure', key: '4', name: 'Rain barrel', cost: { wood: 2, kelp: 1 },
    blurb: 'Collects 1 spring water every 18s (holds 3)' },
  { id: 'beacon', kind: 'structure', key: '5', name: 'Signal beacon', cost: { wood: 4, stone: 2 },
    blurb: 'REQUIRED: the rescue skiff only comes if it burns' },
  { id: 'rack', kind: 'structure', key: '6', name: 'Drying rack', cost: { wood: 2, kelp: 1 },
    blurb: 'Dry a fish into dried fish at the rack' },
  { id: 'torch', kind: 'item', key: '7', name: 'Storm torch', cost: { wood: 1, kelp: 1 },
    blurb: 'Night light; hounds will not close within 70px' },
  { id: 'spear', kind: 'item', key: '8', name: 'Tide spear', cost: { wood: 2, stone: 1 },
    blurb: 'Attack damage 5 → 12, reach 46 → 70' },
  { id: 'bandage', kind: 'item', key: '9', name: 'Kelp bandage', cost: { kelp: 2 },
    blurb: 'Use (key 9): +30 health' },
  { id: 'stew', kind: 'item', key: '0', name: 'Tide stew', cost: { fish: 1, water: 1, kelp: 1 },
    blurb: 'A pot of stew: +60 hunger, +10 health' },
  { id: 'net', kind: 'item', key: '-', name: 'Kelp net', cost: { kelp: 2, wood: 1 },
    blurb: 'Gather +1 each; fish from the shallows (E at the shore)' },
  { id: 'bell', kind: 'item', key: '=', name: 'Tide bell', cost: { stone: 1, kelp: 1 },
    blurb: 'Use (key =): drive off every raider within 260px' },
];
export const CRAFT_BY_ID = Object.fromEntries(CRAFTS.map((c) => [c.id, c]));

/** The 3 night raiders of the Drowned Pack. */
export const RAIDERS = {
  hound: { label: 'Drowned Hound', hp: 24, speed: 152, damage: 8, score: 20, radius: 13, color: '#2e4a3a', eye: '#a8ff6a' },
  wraith: { label: 'Tide Wraith', hp: 36, speed: 106, damage: 12, score: 30, radius: 15, color: '#3a3f5e', eye: '#8fd8ff' },
  mire: { label: 'Salt Mire', hp: 60, speed: 62, damage: 16, score: 40, radius: 19, color: '#4a3f2e', eye: '#ffb84d' },
};
export const RAIDER_ORDER = ['hound', 'wraith', 'mire'];

export const TUNING = {
  hungerDrainPerSec: 100 / 150, // a full belly lasts about 1.7 days
  starveDamagePerSec: 2.5,
  campfireHealPerSec: 2.0,
  hungerHealThreshold: 40,
  nodeRespawnSec: 25,
  trapIntervalSec: 22,
  trapMax: 3,
  barrelIntervalSec: 18,
  barrelMax: 3,
  gatherCooldown: 0.55,
  springCooldown: 3,
  shoreFishCooldown: 6,
  shelterHeal: 25,
  bandageHeal: 30,
  raiderAttackCooldown: 0.9,
  raiderContact: 28,
  nightWaveBase: 2, // wave size = min(2 + day, 7)
  nightWaveMax: 7,
};

export const PALETTE = {
  seaDeep: '#0d3a52',
  sea: '#14607f',
  seaLight: '#1e7d9e',
  sand: '#d9c184',
  sandWet: '#bfa668',
  grass: '#5d8a4a',
  grassDry: '#7a9a4e',
  rock: '#8d8f96',
  text: '#f4efe2',
  muted: '#c9c2ab',
  panel: 'rgba(12, 20, 28, 0.78)',
  panelEdge: '#4a5a66',
  health: '#e5534b',
  hunger: '#f2a93b',
  player: '#e8b64c',
  cloak: '#2f6f8f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const BEST_KEY = 'greyhook-isle.best';

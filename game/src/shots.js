// The screenshot scenes behind ?shot=title|gather|build|night. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot (walk to the nearest node of the type it still needs, gather, eat when
// hungry, craft the moment a recipe is affordable, fight the nearest raider), so the
// frame is what a real game looks like and the same seed always gives the same frame.
import { STEP, PLAYER, CRAFT_BY_ID } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const IDLE_SECONDS = 8;
const GATHER_SECONDS = 26;
const BUILD_LIMIT_SECONDS = 240;
const NIGHT_FIGHT_SECONDS = 3;

function steerTo(state, x, y) {
  const p = state.player;
  const dx = x - p.x;
  const dy = y - p.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

function nearestNodeOf(state, types) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const n of state.nodes) {
    if (n.amount <= 0 || !types.includes(n.type)) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

function nearestRaider(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const r of state.raiders) {
    if (!r.active) continue;
    const d = Math.hypot(r.x - p.x, r.y - p.y);
    if (d < bestD) { bestD = d; best = r; }
  }
  return best;
}

/** One autopilot step: walk at `target` (or stand), gathering when close. */
function gatherStep(world, target) {
  const state = world.state;
  const p = state.player;
  if (!target) return;
  const d = Math.hypot(target.x - p.x, target.y - p.y);
  if (d < PLAYER.gatherRange - 6) {
    world.step(STEP, { x: 0, y: 0 }, { gather: true });
  } else {
    world.step(STEP, steerTo(state, target.x, target.y), null);
  }
}

function eatIfHungry(world) {
  const state = world.state;
  const p = state.player;
  if (p.hunger < 70 && (state.inv.shellfish > 0 || state.inv.kelp > 0
    || state.food.stew > 0 || state.food.grilled > 0 || state.food.dried > 0 || state.food.roasted > 0)) {
    world.step(STEP, { x: 0, y: 0 }, { eat: true });
    return true;
  }
  return false;
}

function stageGather(world) {
  // Day 1, morning: gather driftwood, then shellfish, then kelp — a real morning's work.
  world.state.timeOfDay = 0.2;
  world.state.phase = 'morning';
  const want = ['wood', 'wood', 'wood', 'shellfish', 'shellfish', 'kelp', 'stone'];
  let gathered = 0;
  for (let i = 0; i < GATHER_SECONDS / STEP && gathered < 7; i += 1) {
    if (world.state.over) break;
    if (eatIfHungry(world)) continue;
    const target = nearestNodeOf(world.state, [want[Math.min(gathered, want.length - 1)]]);
    if (!target) break;
    const before = world.state.gathered;
    gatherStep(world, target);
    if (world.state.gathered > before) gathered += 1;
  }
  // Walk to one more node so Mara is caught mid-gather in the frame.
  const next = nearestNodeOf(world.state, ['kelp', 'wood']);
  if (next) {
    for (let i = 0; i < 2 / STEP; i += 1) {
      const d = Math.hypot(next.x - world.state.player.x, next.y - world.state.player.y);
      if (d < PLAYER.gatherRange - 6) break;
      world.step(STEP, steerTo(world.state, next.x, next.y), null);
    }
  }
  return { screen: SCREEN_PLAY, best: world.state.score };
}

function stageBuild(world) {
  // Gather until every structure, the torch and the spear are affordable, crafting
  // each the moment its cost is met; then jump to dusk on day 2 with the camp built.
  const order = ['campfire', 'fishtrap', 'shelter', 'barrel', 'beacon', 'rack', 'torch', 'spear'];
  let built = 0;
  for (let i = 0; i < BUILD_LIMIT_SECONDS / STEP && built < order.length; i += 1) {
    const state = world.state;
    if (state.over) break;
    if (eatIfHungry(world)) continue;
    // Craft whatever is affordable next in the order.
    let crafted = false;
    for (const id of order) {
      const def = CRAFT_BY_ID[id];
      const done = def.kind === 'structure'
        ? state.structures.some((s) => s.id === id)
        : (id === 'torch' && state.items.torch) || (id === 'spear' && state.items.spear);
      if (done) continue;
      const afford = Object.entries(def.cost).every(([k, v]) => state.inv[k] >= v);
      if (afford) {
        world.step(STEP, { x: 0, y: 0 }, { craft: id });
        built += 1;
        crafted = true;
        break;
      }
    }
    if (crafted) continue;
    // Otherwise gather the scarcest needed resource.
    const need = { wood: 0, stone: 0, kelp: 0, shellfish: 0 };
    for (const id of order) {
      const def = CRAFT_BY_ID[id];
      const done = def.kind === 'structure'
        ? state.structures.some((s) => s.id === id)
        : (id === 'torch' && state.items.torch) || (id === 'spear' && state.items.spear);
      if (done) continue;
      for (const [k, v] of Object.entries(def.cost)) need[k] = Math.max(need[k], v - state.inv[k]);
    }
    const types = ['wood', 'stone', 'kelp'].filter((k) => need[k] > 0);
    if (state.player.hunger < 55) types.push('shellfish');
    const target = nearestNodeOf(state, types.length > 0 ? types : ['wood']);
    if (!target) break;
    gatherStep(world, target);
  }
  // Dusk, day 2: the camp stands, the trap and barrel have had time to fill.
  // Only 10 seconds pass here: 30 would carry the clock through night, and the
  // Pack would find Mara standing in the open with her back turned.
  world.state.day = 2;
  world.state.timeOfDay = 0.72;
  world.state.phase = 'dusk';
  for (let i = 0; i < 10 / STEP; i += 1) {
    if (world.state.over) break;
    world.step(STEP, { x: 0, y: 0 }, null);
  }
  // Mara stands by the campfire, admiring the work.
  const fire = world.state.structures.find((s) => s.id === 'campfire');
  if (fire) {
    for (let i = 0; i < 3 / STEP; i += 1) {
      const p = world.state.player;
      const d = Math.hypot(fire.x - p.x, fire.y - p.y);
      if (d < 46) break;
      world.step(STEP, steerTo(world.state, fire.x + 40, fire.y + 26), null);
    }
  }
  world.say('The camp stands — fire, trap, shelter, barrel, beacon, rack');
  return { screen: SCREEN_PLAY, best: world.state.score };
}

function stageNight(world) {
  // A leaner build first: campfire, torch, spear — then night on day 3, and a fight.
  const order = ['campfire', 'torch', 'spear'];
  let built = 0;
  for (let i = 0; i < 150 / STEP && built < order.length; i += 1) {
    const state = world.state;
    if (state.over) break;
    if (eatIfHungry(world)) continue;
    let crafted = false;
    for (const id of order) {
      const def = CRAFT_BY_ID[id];
      const done = def.kind === 'structure'
        ? state.structures.some((s) => s.id === id)
        : (id === 'torch' && state.items.torch) || (id === 'spear' && state.items.spear);
      if (done) continue;
      const afford = Object.entries(def.cost).every(([k, v]) => state.inv[k] >= v);
      if (afford) {
        world.step(STEP, { x: 0, y: 0 }, { craft: id });
        built += 1;
        crafted = true;
        break;
      }
    }
    if (crafted) continue;
    const need = { wood: 0, stone: 0, kelp: 0 };
    for (const id of order) {
      const def = CRAFT_BY_ID[id];
      const done = def.kind === 'structure'
        ? state.structures.some((s) => s.id === id)
        : (id === 'torch' && state.items.torch) || (id === 'spear' && state.items.spear);
      if (done) continue;
      for (const [k, v] of Object.entries(def.cost)) need[k] = Math.max(need[k], v - state.inv[k]);
    }
    const types = ['wood', 'stone', 'kelp'].filter((k) => need[k] > 0);
    if (state.player.hunger < 55) types.push('shellfish');
    const target = nearestNodeOf(state, types.length > 0 ? types : ['wood']);
    if (!target) break;
    gatherStep(world, target);
  }
  // Night, day 3: the Pack comes ashore. Mara holds her ground by the fire and
  // lets them come to her, spear ready, so the frame shows the fight, not a chase.
  world.state.day = 3;
  world.state.timeOfDay = 0.86;
  world.state.phase = 'night';
  world.state.nightSpawned = false;
  world.state.player.health = 100;
  world.state.player.hunger = 90;
  const fire = world.state.structures.find((s) => s.id === 'campfire');
  if (fire) {
    world.state.player.x = fire.x + 40;
    world.state.player.y = fire.y + 26;
  }
  for (let i = 0; i < NIGHT_FIGHT_SECONDS / STEP; i += 1) {
    const state = world.state;
    if (state.over) break;
    const p = state.player;
    const raider = nearestRaider(state);
    if (!raider) { world.step(STEP, { x: 0, y: 0 }, null); continue; }
    const d = Math.hypot(raider.x - p.x, raider.y - p.y);
    if (fire && Math.hypot(fire.x - p.x, fire.y - p.y) > 70) {
      world.step(STEP, steerTo(state, fire.x + 40, fire.y + 26), null);
    } else if (d < 66) {
      p.facing = raider.x >= p.x ? 1 : -1;
      world.step(STEP, { x: 0, y: 0 }, { attack: true });
    } else {
      // Stand fast: the Pack closes the distance itself.
      world.step(STEP, { x: 0, y: 0 }, null);
    }
  }
  world.say('Night falls — the Drowned Pack is here. Hold the fire!');
  return { screen: SCREEN_PLAY, best: world.state.score };
}

/**
 * Set `world` to the named scene (title, gather, build or night; any other name is
 * title) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'gather') return stageGather(world);
  if (name === 'build') return stageBuild(world);
  if (name === 'night') return stageNight(world);
  for (let index = 0; index < IDLE_SECONDS / STEP; index += 1) world.step(STEP, { x: 0, y: 0 }, null, true);
  return { screen: SCREEN_TITLE, best: 0 };
}

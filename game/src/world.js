// Greyhook Isle — the game's rules and state, with no drawing and no browser in it:
// Mara, the island, the nodes she gathers, the 12 crafts, the day/night cycle, hunger
// and health, and the Drowned Pack that comes at night. step() advances one fixed step
// and returns what happened as bit flags, so the caller can react (sound, announcements)
// without the world knowing about screens or sound. Nothing here allocates after
// createWorld returns, and every random draw comes from the seeded generator, so the
// same seed always replays the same game.

import {
  CAMP, CRAFT_BY_ID, FOODS, ISLAND, PHASES, PLAYER, RAIDERS, RAIDER_ORDER,
  RESOURCE_ORDER, TUNING, WIN_DAY, DAY_LENGTH,
} from './config.js';

export const EVENT_GATHER = 1;
export const EVENT_CRAFT = 2;
export const EVENT_BUILD = 4;
export const EVENT_EAT = 8;
export const EVENT_HIT = 16;
export const EVENT_RAIDER_DOWN = 32;
export const EVENT_NIGHT = 64;
export const EVENT_DAWN = 128;
export const EVENT_OVER = 256;
export const EVENT_WIN = 512;
export const EVENT_BELL = 1024;
export const EVENT_COOK = 2048;

const NODE_TYPES = ['wood', 'wood', 'stone', 'kelp', 'shellfish'];
const NODE_COUNT = 26;

/** Fixed plots around the camp where structures are built, in build order. */
const PLOTS = [
  { dx: -58, dy: -34 }, { dx: 58, dy: -34 }, { dx: -72, dy: 30 },
  { dx: 72, dy: 30 }, { dx: 0, dy: -62 }, { dx: 0, dy: 62 },
];

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function insideIsland(x, y, margin) {
  const nx = (x - ISLAND.cx) / (ISLAND.rx - (margin ?? 0));
  const ny = (y - ISLAND.cy) / (ISLAND.ry - (margin ?? 0));
  return nx * nx + ny * ny <= 1;
}

export function createWorld(random) {
  const nodes = [];
  for (let i = 0; i < NODE_COUNT; i += 1) {
    nodes.push({ type: 'wood', x: 0, y: 0, amount: 0, respawn: 0, bob: 0 });
  }
  const raiders = [];
  for (let i = 0; i < 12; i += 1) {
    raiders.push({ active: false, kind: 'hound', x: 0, y: 0, hp: 0, attackCd: 0, flash: 0, wobble: 0 });
  }
  const structures = [];
  for (let i = 0; i < 6; i += 1) {
    structures.push({ id: '', x: 0, y: 0, stored: 0, timer: 0, usedToday: false });
  }
  const particles = [];
  for (let i = 0; i < 48; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, color: '#fff', size: 2 });
  }
  const toasts = [];
  for (let i = 0; i < 6; i += 1) {
    toasts.push({ active: false, text: '', life: 0 });
  }

  const state = {
    player: {
      x: CAMP.x, y: CAMP.y + 84, dir: 1, moving: false,
      health: 100, hunger: 100, invulnerable: 0, attackCd: 0, attackAnim: 0,
      gatherCd: 0, springCd: 0, shoreCd: 0, facing: 1,
    },
    inv: { wood: 0, stone: 0, kelp: 0, shellfish: 0, water: 0, fish: 0 },
    food: { roasted: 0, grilled: 0, dried: 0, stew: 0 },
    items: { torch: false, spear: false, net: false, bandage: 0, bell: 0 },
    nodes, raiders, structures, particles, toasts,
    day: 1, timeOfDay: 0.06, animTime: 0, elapsed: 0,
    score: 0, craftsMade: 0, raidersBeaten: 0, gathered: 0,
    nightSpawned: false, shelterDay: 0, over: false, won: false,
    beaconBuilt: false, campfireLit: false, phase: 'dawn',
    message: '', messageLife: 0,
  };

  function toast(text) {
    for (const t of toasts) {
      if (!t.active) { t.active = true; t.text = text; t.life = 3.2; return; }
    }
    toasts[0].text = text; toasts[0].life = 3.2; toasts[0].active = true;
  }

  function burst(x, y, color, n, speed) {
    let made = 0;
    for (const p of particles) {
      if (made >= n) break;
      if (p.active) continue;
      p.active = true; p.x = x; p.y = y;
      const a = random() * Math.PI * 2;
      p.vx = Math.cos(a) * speed * (0.4 + random() * 0.8);
      p.vy = Math.sin(a) * speed * (0.4 + random() * 0.8) - 20;
      p.life = p.max = 0.5 + random() * 0.5;
      p.color = color; p.size = 2 + random() * 3;
      made += 1;
    }
  }

  function placeNodes() {
    for (let i = 0; i < nodes.length; i += 1) {
      const n = nodes[i];
      n.type = NODE_TYPES[i % NODE_TYPES.length];
      // Wood on the beach ring, stone on the rocky north, kelp in the shallows,
      // shellfish in the tide pools: pick a spot that fits the type, then jitter.
      let x = 0; let y = 0; let tries = 0;
      do {
        const a = random() * Math.PI * 2;
        const r = 0.55 + random() * 0.42;
        x = ISLAND.cx + Math.cos(a) * ISLAND.rx * r;
        y = ISLAND.cy + Math.sin(a) * ISLAND.ry * r;
        tries += 1;
        if (n.type === 'wood' && r < 0.8) continue;
        if (n.type === 'stone' && y > ISLAND.cy - 20) continue;
        if (n.type === 'kelp' && r < 0.92) continue;
        if (n.type === 'shellfish' && r < 0.55) continue;
        break;
      } while (tries < 24);
      n.x = x; n.y = y; n.amount = 2 + Math.floor(random() * 2); n.respawn = 0; n.bob = random() * 6.28;
    }
    // The spring: a fixed fresh-water pool on the north shore.
    state.spring = { x: ISLAND.cx - 180, y: ISLAND.cy - ISLAND.ry + 42 };
  }

  function reset() {
    const p = state.player;
    p.x = CAMP.x; p.y = CAMP.y + 84; p.dir = 1; p.moving = false;
    p.health = 100; p.hunger = 100; p.invulnerable = 0; p.attackCd = 0; p.attackAnim = 0;
    p.gatherCd = 0; p.springCd = 0; p.shoreCd = 0; p.facing = 1;
    for (const k of RESOURCE_ORDER) state.inv[k] = 0;
    for (const k of Object.keys(state.food)) state.food[k] = 0;
    state.items.torch = false; state.items.spear = false; state.items.net = false;
    state.items.bandage = 0; state.items.bell = 0;
    for (const r of raiders) r.active = false;
    for (const s of structures) { s.id = ''; s.stored = 0; s.timer = 0; s.usedToday = false; }
    for (const pt of particles) pt.active = false;
    for (const t of toasts) t.active = false;
    state.day = 1; state.timeOfDay = 0.06; state.animTime = 0; state.elapsed = 0;
    state.score = 0; state.craftsMade = 0; state.raidersBeaten = 0; state.gathered = 0;
    state.nightSpawned = false; state.shelterDay = 0; state.over = false; state.won = false;
    state.beaconBuilt = false; state.campfireLit = false; state.phase = 'dawn';
    state.message = ''; state.messageLife = 0;
    placeNodes();
  }

  function phaseNow() {
    const t = state.timeOfDay;
    for (const p of PHASES) if (t >= p.from && t < p.to) return p.id;
    return 'night';
  }

  function structureById(id) {
    for (const s of structures) if (s.id === id) return s;
    return null;
  }

  function freeStructureSlot() {
    for (const s of structures) if (s.id === '') return s;
    return null;
  }

  function canAfford(cost) {
    for (const k of Object.keys(cost)) if ((state.inv[k] ?? 0) < cost[k]) return false;
    return true;
  }

  function pay(cost) {
    for (const k of Object.keys(cost)) state.inv[k] -= cost[k];
  }

  /** Craft or build by id. Returns an event flag (0 when it cannot be made). */
  function craft(id) {
    const def = CRAFT_BY_ID[id];
    if (!def || state.over || state.won) return 0;
    if (def.kind === 'structure') {
      if (structureById(id)) { toast(`${def.name} is already built`); return 0; }
      const slot = freeStructureSlot();
      if (!slot) { toast('No free building plot'); return 0; }
      if (!canAfford(def.cost)) { toast(`Need ${costText(def.cost)} for ${def.name}`); return 0; }
      pay(def.cost);
      const plot = PLOTS[structures.indexOf(slot)];
      slot.id = id; slot.x = CAMP.x + plot.dx; slot.y = CAMP.y + plot.dy;
      slot.stored = 0; slot.timer = 0; slot.usedToday = false;
      if (id === 'beacon') state.beaconBuilt = true;
      if (id === 'campfire') state.campfireLit = true;
      state.craftsMade += 1; state.score += 25;
      burst(slot.x, slot.y, '#ffd23f', 10, 90);
      toast(`Built ${def.name}! (+25)`);
      return EVENT_BUILD;
    }
    if (id === 'torch' && state.items.torch) { toast('You already carry a storm torch'); return 0; }
    if (id === 'spear' && state.items.spear) { toast('You already carry a tide spear'); return 0; }
    if (id === 'net' && state.items.net) { toast('You already carry a kelp net'); return 0; }
    if (!canAfford(def.cost)) { toast(`Need ${costText(def.cost)} for ${def.name}`); return 0; }
    pay(def.cost);
    if (id === 'bandage') state.items.bandage += 1;
    else if (id === 'bell') state.items.bell += 1;
    else if (id === 'stew') state.food.stew += 1;
    else if (id === 'torch') state.items.torch = true;
    else if (id === 'spear') state.items.spear = true;
    else if (id === 'net') state.items.net = true;
    state.craftsMade += 1; state.score += 15;
    burst(state.player.x, state.player.y, '#8fd8ff', 8, 70);
    toast(`Crafted ${def.name}! (+15)`);
    return EVENT_CRAFT;
  }

  function costText(cost) {
    return Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(' + ');
  }

  /** Nearest gatherable node within range, or null. */
  function nearestNode() {
    const p = state.player;
    let best = null; let bestD = PLAYER.gatherRange;
    for (const n of nodes) {
      if (n.amount <= 0) continue;
      const d = dist(p.x, p.y, n.x, n.y);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  /** What pressing E does right now: gather, collect, cook, rest, dry, or fish. */
  function contextAction() {
    const p = state.player;
    if (state.over || state.won) return '';
    // Structures first: the nearest usable one wins.
    for (const s of structures) {
      if (!s.id || dist(p.x, p.y, s.x, s.y) > PLAYER.interactRange) continue;
      if (s.id === 'fishtrap' && s.stored > 0) {
        s.stored -= 1; state.inv.fish += 1; state.score += 5;
        burst(s.x, s.y, '#e8c85f', 6, 60);
        toast('Collected a fish from the trap (+5)');
        return 'collect';
      }
      if (s.id === 'barrel' && s.stored > 0) {
        s.stored -= 1; state.inv.water += 1;
        toast('Collected spring water from the barrel');
        return 'collect';
      }
      if (s.id === 'shelter' && state.shelterDay !== state.day) {
        state.shelterDay = state.day;
        p.health = Math.min(100, p.health + TUNING.shelterHeal);
        toast(`Rested in the shelter (+${TUNING.shelterHeal} health)`);
        return 'rest';
      }
      if (s.id === 'rack' && state.inv.fish > 0) {
        state.inv.fish -= 1; state.food.dried += 1; state.score += 5;
        toast('Dried a fish on the rack (+5)');
        return 'dry';
      }
      if (s.id === 'campfire') {
        if (state.inv.fish > 0) {
          state.inv.fish -= 1; state.food.grilled += 1; state.score += 5;
          burst(s.x, s.y, '#ff9a3c', 8, 70);
          toast('Grilled a fish over the campfire (+5)');
          return 'cook';
        }
        if (state.inv.shellfish > 0) {
          state.inv.shellfish -= 1; state.food.roasted += 1; state.score += 5;
          burst(s.x, s.y, '#ff9a3c', 8, 70);
          toast('Roasted shellfish over the campfire (+5)');
          return 'cook';
        }
      }
    }
    // The spring.
    if (state.spring && dist(p.x, p.y, state.spring.x, state.spring.y) < 52 && p.springCd <= 0) {
      p.springCd = TUNING.springCooldown;
      state.inv.water += 1;
      burst(state.spring.x, state.spring.y, '#5fb7e8', 6, 50);
      toast('Drew spring water');
      return 'spring';
    }
    // Fishing from the shallows with a net.
    if (state.items.net && !insideIsland(p.x, p.y, -8) && p.shoreCd <= 0) {
      p.shoreCd = TUNING.shoreFishCooldown;
      state.inv.fish += 1; state.score += 5;
      burst(p.x, p.y, '#e8c85f', 6, 60);
      toast('Netted a fish in the shallows (+5)');
      return 'fish';
    }
    return '';
  }

  /** Gather the nearest node. Returns an event flag. */
  function gather() {
    const p = state.player;
    if (state.over || state.won || p.gatherCd > 0) return 0;
    const n = nearestNode();
    if (!n) return 0;
    p.gatherCd = TUNING.gatherCooldown;
    const yieldN = 2 + (state.items.net ? 1 : 0);
    const got = Math.min(yieldN, n.amount);
    n.amount -= got;
    if (n.amount <= 0) n.respawn = TUNING.nodeRespawnSec;
    state.inv[n.type] += got;
    state.gathered += got; state.score += 2 * got;
    burst(n.x, n.y, '#ffe9a8', 7, 60);
    toast(`+${got} ${n.type}`);
    return EVENT_GATHER;
  }

  /** Eat the best food on hand. Returns an event flag. */
  function eat() {
    const p = state.player;
    if (state.over || state.won) return 0;
    const order = ['stew', 'grilled', 'dried', 'roasted'];
    for (const id of order) {
      if (state.food[id] > 0) {
        state.food[id] -= 1;
        p.hunger = Math.min(100, p.hunger + FOODS[id].hunger);
        p.health = Math.min(100, p.health + FOODS[id].health);
        toast(`Ate ${FOODS[id].label} (+${FOODS[id].hunger} hunger)`);
        return EVENT_EAT;
      }
    }
    if (state.inv.shellfish > 0) {
      state.inv.shellfish -= 1;
      p.hunger = Math.min(100, p.hunger + FOODS.shellfish.hunger);
      toast('Ate raw shellfish (+12 hunger)');
      return EVENT_EAT;
    }
    if (state.inv.kelp > 0) {
      state.inv.kelp -= 1;
      p.hunger = Math.min(100, p.hunger + FOODS.kelp.hunger);
      toast('Ate raw kelp (+6 hunger)');
      return EVENT_EAT;
    }
    toast('Nothing to eat — gather shellfish or fish');
    return 0;
  }

  /** Use a consumable item: bandage (heal) or tide bell (repel). */
  function useItem(id) {
    const p = state.player;
    if (state.over || state.won) return 0;
    if (id === 'bandage') {
      if (state.items.bandage <= 0) { toast('No kelp bandage — craft one (key 9)'); return 0; }
      if (p.health >= 100) { toast('Already at full health'); return 0; }
      state.items.bandage -= 1;
      p.health = Math.min(100, p.health + TUNING.bandageHeal);
      toast(`Bandaged up (+${TUNING.bandageHeal} health)`);
      return EVENT_EAT;
    }
    if (id === 'bell') {
      if (state.items.bell <= 0) { toast('No tide bell — craft one (key =)'); return 0; }
      let driven = 0;
      for (const r of raiders) {
        if (!r.active) continue;
        if (dist(p.x, p.y, r.x, r.y) < 260) { r.active = false; driven += 1; state.score += 5; }
      }
      if (driven === 0) { toast('The bell rings over an empty shore'); return 0; }
      state.items.bell -= 1;
      state.raidersBeaten += driven;
      burst(p.x, p.y, '#bfe9ff', 16, 140);
      toast(`The tide bell drives off ${driven} raider${driven > 1 ? 's' : ''}!`);
      return EVENT_BELL;
    }
    return 0;
  }

  /** Swing the spear (or fists). Hits raiders in front of Mara. */
  function attack() {
    const p = state.player;
    if (state.over || state.won || p.attackCd > 0) return 0;
    p.attackCd = PLAYER.attackCooldown;
    p.attackAnim = 0.3;
    const range = state.items.spear ? 70 : PLAYER.attackRange;
    const damage = state.items.spear ? 12 : PLAYER.attackDamage;
    let events = 0;
    for (const r of raiders) {
      if (!r.active) continue;
      const d = dist(p.x, p.y, r.x, r.y);
      if (d > range + RAIDERS[r.kind].radius) continue;
      // Must be roughly in front of Mara's facing.
      const facingX = p.x + p.facing * 20;
      if (Math.abs(r.x - facingX) > range + 20 && Math.abs(r.y - p.y) > 44) continue;
      r.hp -= damage;
      r.flash = 0.18;
      burst(r.x, r.y, '#ffffff', 5, 80);
      if (r.hp <= 0) {
        r.active = false;
        state.raidersBeaten += 1;
        state.score += RAIDERS[r.kind].score;
        toast(`${RAIDERS[r.kind].label} driven off! (+${RAIDERS[r.kind].score})`);
        events |= EVENT_RAIDER_DOWN;
      }
    }
    return events;
  }

  function freeRaider() {
    for (const r of raiders) if (!r.active) return r;
    return null;
  }

  function spawnRaider(kind, x, y) {
    const r = freeRaider();
    if (!r) return;
    r.active = true; r.kind = kind; r.x = x; r.y = y;
    r.hp = RAIDERS[kind].hp; r.attackCd = 0; r.flash = 0; r.wobble = random() * 6.28;
  }

  /** The night wave: the Drowned Pack comes ashore. */
  function startNight() {
    const count = Math.min(TUNING.nightWaveBase + state.day, TUNING.nightWaveMax);
    for (let i = 0; i < count; i += 1) {
      const kind = RAIDER_ORDER[i % RAIDER_ORDER.length];
      const a = random() * Math.PI * 2;
      const x = ISLAND.cx + Math.cos(a) * (ISLAND.rx + 26);
      const y = ISLAND.cy + Math.sin(a) * (ISLAND.ry + 26);
      spawnRaider(kind, x, y);
    }
    toast(`Night falls — ${count} of the Drowned Pack come ashore!`);
  }

  /** One fixed step. `move` is {x, y} in [-1, 1]; `act` holds one-shot flags. */
  function step(dt, move, act, harmless) {
    let events = 0;
    const p = state.player;
    if (state.over || state.won) {
      // Let particles settle on the end screens.
      for (const pt of particles) {
        if (!pt.active) continue;
        pt.life -= dt;
        if (pt.life <= 0) { pt.active = false; continue; }
        pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      }
      return 0;
    }
    state.animTime += dt;
    state.elapsed += dt;

    // --- clock: a day passes, phases turn, nights spawn the Pack ---
    const prevPhase = state.phase;
    state.timeOfDay += dt / DAY_LENGTH;
    if (state.timeOfDay >= 1) {
      state.timeOfDay -= 1;
      state.day += 1;
      state.nightSpawned = false;
      if (state.day >= WIN_DAY && state.beaconBuilt) {
        state.won = true;
        state.score += 200;
        toast('Dawn of day 8 — the rescue skiff is coming!');
        return EVENT_WIN;
      }
      if (state.day >= WIN_DAY && !state.beaconBuilt) {
        toast('Dawn of day 8 — but no beacon burns! Build the signal beacon!');
      }
      events |= EVENT_DAWN;
    }
    state.phase = phaseNow();
    if (state.phase === 'night' && !state.nightSpawned) {
      state.nightSpawned = true;
      startNight();
      events |= EVENT_NIGHT;
    }
    if (state.phase === 'dawn' && prevPhase === 'night') {
      // Sunlight dissolves whatever of the Pack is left.
      for (const r of raiders) {
        if (!r.active) continue;
        r.active = false;
        state.score += 5;
      }
    }

    // --- movement, clamped to the island ---
    const mx = move?.x ?? 0;
    const my = move?.y ?? 0;
    const len = Math.hypot(mx, my);
    p.moving = len > 0.1;
    if (p.moving) {
      const nx = p.x + (mx / (len || 1)) * PLAYER.speed * dt;
      const ny = p.y + (my / (len || 1)) * PLAYER.speed * dt;
      if (insideIsland(nx, p.y, 14)) p.x = nx;
      if (insideIsland(p.x, ny, 14)) p.y = ny;
      if (Math.abs(mx) > 0.1) p.facing = mx > 0 ? 1 : -1;
      p.dir = Math.atan2(my, mx);
    }
    if (p.invulnerable > 0) p.invulnerable = Math.max(0, p.invulnerable - dt);
    if (p.attackCd > 0) p.attackCd = Math.max(0, p.attackCd - dt);
    if (p.attackAnim > 0) p.attackAnim = Math.max(0, p.attackAnim - dt);
    if (p.gatherCd > 0) p.gatherCd = Math.max(0, p.gatherCd - dt);
    if (p.springCd > 0) p.springCd = Math.max(0, p.springCd - dt);
    if (p.shoreCd > 0) p.shoreCd = Math.max(0, p.shoreCd - dt);

    // --- one-shot actions ---
    if (act) {
      if (act.attack) events |= attack();
      if (act.eat) events |= eat();
      if (act.bandage) events |= useItem('bandage');
      if (act.bell) events |= useItem('bell');
      if (act.interact || act.gather) {
        // E first tries the context action (collect, cook, rest, draw water, fish);
        // only when there is nothing to use does it gather the nearest node.
        let what = '';
        if (act.interact) what = contextAction();
        if (what === 'cook') events |= EVENT_COOK;
        else if (what === 'collect' || what === 'spring' || what === 'fish' || what === 'dry') events |= EVENT_GATHER;
        else if (what === 'rest') events |= EVENT_EAT;
        else if (act.gather) events |= gather();
      }
      if (act.craft) events |= craft(act.craft);
    }

    // --- hunger, health ---
    p.hunger = Math.max(0, p.hunger - TUNING.hungerDrainPerSec * dt);
    if (p.hunger <= 0) {
      p.health -= TUNING.starveDamagePerSec * dt;
      if (Math.floor(state.animTime * 2) !== Math.floor((state.animTime - dt) * 2)) toast('Starving! Eat something!');
    } else if (p.hunger > TUNING.hungerHealThreshold && state.campfireLit) {
      const fire = structureById('campfire');
      if (fire && dist(p.x, p.y, fire.x, fire.y) < 110) {
        p.health = Math.min(100, p.health + TUNING.campfireHealPerSec * dt);
      }
    }
    if (p.health <= 0) {
      p.health = 0;
      state.over = true;
      return events | EVENT_OVER;
    }

    // --- nodes respawn ---
    for (const n of nodes) {
      if (n.amount <= 0) {
        n.respawn -= dt;
        if (n.respawn <= 0) n.amount = 2 + Math.floor(random() * 2);
      }
    }

    // --- structures produce ---
    for (const s of structures) {
      if (!s.id) continue;
      if (s.id === 'fishtrap' && s.stored < TUNING.trapMax) {
        s.timer += dt;
        if (s.timer >= TUNING.trapIntervalSec) { s.timer = 0; s.stored += 1; }
      }
      if (s.id === 'barrel' && s.stored < TUNING.barrelMax) {
        s.timer += dt;
        if (s.timer >= TUNING.barrelIntervalSec) { s.timer = 0; s.stored += 1; }
      }
    }

    // --- raiders hunt ---
    for (const r of raiders) {
      if (!r.active) continue;
      const def = RAIDERS[r.kind];
      r.wobble += dt * 3;
      if (r.flash > 0) r.flash = Math.max(0, r.flash - dt);
      if (r.attackCd > 0) r.attackCd = Math.max(0, r.attackCd - dt);
      const d = dist(p.x, p.y, r.x, r.y);
      // Hounds keep off a lit torch.
      if (r.kind === 'hound' && state.items.torch && d < 70) {
        const away = Math.atan2(r.y - p.y, r.x - p.x);
        r.x += Math.cos(away) * def.speed * 0.6 * dt;
        r.y += Math.sin(away) * def.speed * 0.6 * dt;
        continue;
      }
      const a = Math.atan2(p.y - r.y, p.x - r.x);
      const wob = Math.sin(r.wobble) * 0.35;
      r.x += Math.cos(a + wob) * def.speed * dt;
      r.y += Math.sin(a + wob) * def.speed * dt;
      if (d < TUNING.raiderContact && r.attackCd <= 0 && !harmless) {
        r.attackCd = TUNING.raiderAttackCooldown;
        if (p.invulnerable <= 0) {
          p.health -= def.damage;
          p.invulnerable = PLAYER.invulnerable;
          burst(p.x, p.y, '#e5534b', 8, 90);
          toast(`${def.label} hits Mara! (-${def.damage} health)`);
          events |= EVENT_HIT;
          if (p.health <= 0) {
            p.health = 0;
            state.over = true;
            return events | EVENT_OVER;
          }
        }
      }
    }

    // --- particles ---
    for (const pt of particles) {
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) { pt.active = false; continue; }
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 60 * dt;
    }

    // --- toasts ---
    for (const t of toasts) {
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) t.active = false;
    }
    if (state.messageLife > 0) {
      state.messageLife -= dt;
      if (state.messageLife <= 0) state.message = '';
    }
    return events;
  }

  /** A line describing what E would do now (for the HUD prompt). */
  function contextHint() {
    const p = state.player;
    if (state.over || state.won) return '';
    for (const s of structures) {
      if (!s.id || dist(p.x, p.y, s.x, s.y) > PLAYER.interactRange) continue;
      if (s.id === 'fishtrap' && s.stored > 0) return 'E — collect fish from the trap';
      if (s.id === 'barrel' && s.stored > 0) return 'E — collect water from the barrel';
      if (s.id === 'shelter' && state.shelterDay !== state.day) return 'E — rest in the shelter (+25 health)';
      if (s.id === 'rack' && state.inv.fish > 0) return 'E — dry a fish on the rack';
      if (s.id === 'campfire' && (state.inv.fish > 0 || state.inv.shellfish > 0)) return 'E — cook at the campfire';
    }
    if (nearestNode()) return 'E — gather';
    if (state.spring && dist(p.x, p.y, state.spring.x, state.spring.y) < 52 && p.springCd <= 0) return 'E — draw spring water';
    if (state.items.net && !insideIsland(p.x, p.y, -8) && p.shoreCd <= 0) return 'E — net a fish in the shallows';
    return '';
  }

  reset();
  return {
    state, reset, step, craft, gather, eat, useItem, attack, contextAction,
    contextHint, startNight, phaseNow, structureById, say: toast,
  };
}

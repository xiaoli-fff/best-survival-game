// Greyhook Isle — everything the eye sees, drawn on one 1280x480 canvas: the tidal
// island in its sea, the camp and its structures, Mara, the Drowned Pack, the
// day/night sky, and the HUD (health, hunger, day and phase, inventory, prompts).
// Pure canvas 2D, no images, no network. All animation comes from state.animTime,
// so the same state always paints the same frame.

import {
  CANVAS_W, CANVAS_H, CRAFTS, FOODS, ISLAND, CAMP, PALETTE, FONT, PHASES,
  RAIDERS, RESOURCES, RESOURCE_ORDER, WIN_DAY,
} from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;
export const SCREEN_WIN = 4;

const TITLE = 'GREYHOOK ISLE';
const SPEC = '7 days · 5 phases · 12 crafts · 3 night raiders — Mara the tide-keeper holds the isle against the Drowned Pack';

/** Fixed decoration, drawn from one seed so it never moves between runs. */
function makeDecor() {
  const rnd = createRandom(1234);
  const palms = [];
  const rocks = [];
  const pools = [];
  const shells = [];
  for (let i = 0; i < 7; i += 1) {
    const a = rnd() * Math.PI * 2;
    const r = 0.62 + rnd() * 0.3;
    palms.push({
      x: ISLAND.cx + Math.cos(a) * ISLAND.rx * r,
      y: ISLAND.cy + Math.sin(a) * ISLAND.ry * r,
      lean: (rnd() - 0.5) * 0.5, size: 0.85 + rnd() * 0.35,
    });
  }
  for (let i = 0; i < 10; i += 1) {
    const a = rnd() * Math.PI * 2;
    const r = 0.35 + rnd() * 0.55;
    rocks.push({
      x: ISLAND.cx + Math.cos(a) * ISLAND.rx * r,
      y: ISLAND.cy + Math.sin(a) * ISLAND.ry * r,
      s: 5 + rnd() * 9,
    });
  }
  for (let i = 0; i < 5; i += 1) {
    const a = rnd() * Math.PI * 2;
    const r = 0.5 + rnd() * 0.35;
    pools.push({
      x: ISLAND.cx + Math.cos(a) * ISLAND.rx * r,
      y: ISLAND.cy + Math.sin(a) * ISLAND.ry * r,
      rx: 26 + rnd() * 22, ry: 10 + rnd() * 8,
    });
  }
  for (let i = 0; i < 14; i += 1) {
    const a = rnd() * Math.PI * 2;
    const r = 0.8 + rnd() * 0.18;
    shells.push({
      x: ISLAND.cx + Math.cos(a) * ISLAND.rx * r,
      y: ISLAND.cy + Math.sin(a) * ISLAND.ry * r,
      c: ['#f2d8e0', '#e8c85f', '#bfe9ff'][i % 3],
    });
  }
  return { palms, rocks, pools, shells };
}
const DECOR = makeDecor();

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

function darkness(phase, t) {
  if (phase === 'night') return 0.52;
  if (phase === 'dusk') return 0.26;
  if (phase === 'dawn') return 0.12;
  return 0;
}

function skyColor(phase) {
  if (phase === 'night') return '#0a1626';
  if (phase === 'dusk') return '#7a4a5e';
  if (phase === 'dawn') return '#c98a6a';
  return '#7ec8e8';
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function drawSea(state) {
    const t = state.animTime;
    const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    g.addColorStop(0, PALETTE.seaLight);
    g.addColorStop(0.5, PALETTE.sea);
    g.addColorStop(1, PALETTE.seaDeep);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    // Rolling wave lines, drifting with time.
    ctx.strokeStyle = 'rgba(255,255,255,0.20)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i += 1) {
      const yBase = 40 + i * 92;
      ctx.beginPath();
      for (let x = 0; x <= CANVAS_W; x += 16) {
        const y = yBase + Math.sin(x * 0.012 + t * 1.4 + i * 1.7) * 5;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Foam ring where the sea meets the sand.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx + 6 + Math.sin(t * 0.8) * 3, ISLAND.ry + 6 + Math.cos(t * 0.8) * 2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawIsland(state) {
    // Wet sand ring, then dry sand, then grass heart.
    ctx.fillStyle = PALETTE.sandWet;
    ellipse(ctx, ISLAND.cx, ISLAND.cy, ISLAND.rx, ISLAND.ry);
    ctx.fill();
    ctx.fillStyle = PALETTE.sand;
    ellipse(ctx, ISLAND.cx, ISLAND.cy, ISLAND.rx - 16, ISLAND.ry - 12);
    ctx.fill();
    ctx.fillStyle = PALETTE.grass;
    ellipse(ctx, ISLAND.cx, ISLAND.cy, ISLAND.rx - 62, ISLAND.ry - 34);
    ctx.fill();
    ctx.fillStyle = PALETTE.grassDry;
    ellipse(ctx, ISLAND.cx - 60, ISLAND.cy - 18, ISLAND.rx - 200, ISLAND.ry - 90);
    ctx.fill();
    // Tide pools.
    for (const p of DECOR.pools) {
      ctx.fillStyle = '#2f8fb5';
      ellipse(ctx, p.x, p.y, p.rx, p.ry);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ellipse(ctx, p.x - p.rx * 0.25, p.y - p.ry * 0.3, p.rx * 0.5, p.ry * 0.4);
      ctx.fill();
    }
    // The spring: a clear fresh-water pool on the north shore.
    const s = state.spring;
    if (s) {
      ctx.fillStyle = '#7fd0e8';
      ellipse(ctx, s.x, s.y, 30, 13);
      ctx.fill();
      ctx.fillStyle = '#e8f7ff';
      ellipse(ctx, s.x - 6, s.y - 3, 14, 5);
      ctx.fill();
      ctx.fillStyle = '#274b5e';
      ctx.font = '11px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('SPRING', s.x, s.y + 26);
    }
    // Shells on the beach.
    for (const sh of DECOR.shells) {
      ctx.fillStyle = sh.c;
      ctx.beginPath();
      ctx.arc(sh.x, sh.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Rocks.
    for (const r of DECOR.rocks) {
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.moveTo(r.x - r.s, r.y + r.s * 0.5);
      ctx.lineTo(r.x - r.s * 0.4, r.y - r.s * 0.7);
      ctx.lineTo(r.x + r.s * 0.6, r.y - r.s * 0.5);
      ctx.lineTo(r.x + r.s, r.y + r.s * 0.5);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawPalm(p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.strokeStyle = '#7a5a34';
    ctx.lineWidth = 5 * p.size;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(p.lean * 30, -22 * p.size, p.lean * 34, -34 * p.size);
    ctx.stroke();
    ctx.fillStyle = '#3f8a4a';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(p.lean * 34, -34 * p.size);
      ctx.quadraticCurveTo(
        p.lean * 34 + Math.cos(a) * 26 * p.size, -34 * p.size + Math.sin(a) * 14 * p.size - 8,
        p.lean * 34 + Math.cos(a) * 34 * p.size, -34 * p.size + Math.sin(a) * 18 * p.size + 6,
      );
      ctx.quadraticCurveTo(
        p.lean * 34 + Math.cos(a) * 16 * p.size, -34 * p.size + Math.sin(a) * 8 * p.size,
        p.lean * 34, -34 * p.size,
      );
      ctx.fill();
    }
    ctx.fillStyle = '#8a6a3a';
    ctx.beginPath();
    ctx.arc(p.lean * 34 + 4, -30 * p.size, 3.5, 0, Math.PI * 2);
    ctx.arc(p.lean * 34 - 4, -28 * p.size, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawNode(n, t) {
    if (n.amount <= 0) return;
    const bob = Math.sin(t * 2 + n.bob) * 2;
    ctx.save();
    ctx.translate(n.x, n.y + bob);
    if (n.type === 'wood') {
      ctx.strokeStyle = '#8a6a3a';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-14, 4); ctx.lineTo(12, -4);
      ctx.stroke();
      ctx.strokeStyle = '#a8814e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-10, 8); ctx.lineTo(14, 2);
      ctx.stroke();
    } else if (n.type === 'stone') {
      ctx.fillStyle = '#9aa3ad';
      ctx.beginPath();
      ctx.moveTo(-11, 6); ctx.lineTo(-6, -8); ctx.lineTo(6, -9); ctx.lineTo(12, 5);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c6ccd4';
      ctx.beginPath();
      ctx.moveTo(-6, -8); ctx.lineTo(6, -9); ctx.lineTo(2, -2); ctx.lineTo(-4, -1);
      ctx.closePath(); ctx.fill();
    } else if (n.type === 'kelp') {
      ctx.strokeStyle = '#2f7d43';
      ctx.lineWidth = 4;
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(i * 7, 6);
        ctx.quadraticCurveTo(i * 9 + Math.sin(t * 2 + i) * 4, -8, i * 7, -18);
        ctx.stroke();
      }
    } else if (n.type === 'shellfish') {
      ctx.fillStyle = '#f2c6d4';
      ctx.beginPath();
      ctx.arc(-5, 2, 6, Math.PI, 0);
      ctx.arc(5, 2, 6, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#e8a2b4';
      ctx.beginPath(); ctx.arc(0, 2, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // Amount pips.
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('×' + n.amount, n.x, n.y - 20 + bob);
  }

  function drawStructure(s, state) {
    const t = state.animTime;
    ctx.save();
    ctx.translate(s.x, s.y);
    if (s.id === 'campfire') {
      ctx.fillStyle = '#7d7f88';
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 12, Math.sin(a) * 6, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#6a4a26';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-10, 4); ctx.lineTo(10, -4); ctx.moveTo(-10, -4); ctx.lineTo(10, 4); ctx.stroke();
      const fl = 10 + Math.sin(t * 9) * 3 + Math.sin(t * 23) * 1.5;
      ctx.fillStyle = '#ff7a2f';
      ctx.beginPath();
      ctx.moveTo(-8, 2); ctx.quadraticCurveTo(-6, -fl, 0, -fl - 6);
      ctx.quadraticCurveTo(6, -fl, 8, 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(-4, 2); ctx.quadraticCurveTo(-3, -fl * 0.55, 0, -fl * 0.6);
      ctx.quadraticCurveTo(3, -fl * 0.55, 4, 2); ctx.closePath(); ctx.fill();
    } else if (s.id === 'fishtrap') {
      ctx.fillStyle = '#3f6f8f';
      ellipse(ctx, 0, 2, 22, 10);
      ctx.fill();
      ctx.strokeStyle = '#8a6a3a';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 2, 22, 10, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-22, 2); ctx.lineTo(22, 2); ctx.moveTo(0, -8); ctx.lineTo(0, 12); ctx.stroke();
      if (s.stored > 0) {
        ctx.fillStyle = '#e8c85f';
        ctx.beginPath(); ctx.ellipse(-4, 0, 7, 3.5, -0.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 11px ' + FONT; ctx.textAlign = 'center';
        ctx.fillText('×' + s.stored, 0, -14);
      }
    } else if (s.id === 'shelter') {
      ctx.fillStyle = '#b98a4e';
      ctx.beginPath();
      ctx.moveTo(-24, 10); ctx.lineTo(-14, -16); ctx.lineTo(14, -16); ctx.lineTo(24, 10);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8a6a3a';
      ctx.beginPath();
      ctx.moveTo(-24, 10); ctx.lineTo(24, 10); ctx.lineTo(24, 14); ctx.lineTo(-24, 14);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2f3a44';
      rr(ctx, -6, -2, 12, 12, 3); ctx.fill();
    } else if (s.id === 'barrel') {
      ctx.fillStyle = '#a8814e';
      rr(ctx, -11, -14, 22, 28, 5); ctx.fill();
      ctx.strokeStyle = '#5e4020';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-11, -6); ctx.lineTo(11, -6); ctx.moveTo(-11, 6); ctx.lineTo(11, 6); ctx.stroke();
      ctx.fillStyle = '#5fb7e8';
      ctx.beginPath(); ctx.ellipse(0, -14, 11, 4, 0, 0, Math.PI * 2); ctx.fill();
      if (s.stored > 0) {
        ctx.fillStyle = '#fff'; ctx.font = 'bold 11px ' + FONT; ctx.textAlign = 'center';
        ctx.fillText('×' + s.stored, 0, -22);
      }
    } else if (s.id === 'beacon') {
      ctx.strokeStyle = '#6a4a26';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(0, -26); ctx.stroke();
      ctx.fillStyle = '#7d7f88';
      ctx.beginPath(); ctx.ellipse(0, -28, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
      const fl = 9 + Math.sin(t * 11) * 3;
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.moveTo(-7, -28); ctx.quadraticCurveTo(-5, -28 - fl, 0, -28 - fl - 5);
      ctx.quadraticCurveTo(5, -28 - fl, 7, -28); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.arc(0, -30, 3.5, 0, Math.PI * 2); ctx.fill();
    } else if (s.id === 'rack') {
      ctx.strokeStyle = '#6a4a26';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-16, 10); ctx.lineTo(-16, -12); ctx.moveTo(16, 10); ctx.lineTo(16, -12);
      ctx.moveTo(-18, -10); ctx.lineTo(18, -10);
      ctx.stroke();
      ctx.fillStyle = '#e8c85f';
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath(); ctx.ellipse(i * 10, -4, 5, 2.5, 0.3 * i, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawPlayer(state) {
    const p = state.player;
    const t = state.animTime;
    const bob = p.moving ? Math.sin(t * 12) * 2 : Math.sin(t * 2) * 1;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    if (p.invulnerable > 0 && Math.floor(t * 12) % 2 === 0) ctx.globalAlpha = 0.45;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 12 - bob, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
    // Cloak.
    ctx.fillStyle = PALETTE.cloak;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.quadraticCurveTo(11, -6, 12, 10);
    ctx.lineTo(-12, 10);
    ctx.quadraticCurveTo(-11, -6, 0, -16);
    ctx.fill();
    // Hood + face.
    ctx.fillStyle = '#2a5a73';
    ctx.beginPath(); ctx.arc(0, -14, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath(); ctx.arc(p.facing * 2, -13, 5, 0, Math.PI * 2); ctx.fill();
    // Lantern in hand (and torch glow when owned).
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.arc(p.facing * 12, -2, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a6a3a';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(p.facing * 8, 2); ctx.lineTo(p.facing * 12, -2); ctx.stroke();
    // Spear, held upright when owned.
    if (state.items.spear) {
      ctx.strokeStyle = '#c9a86a';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-p.facing * 10, 8); ctx.lineTo(-p.facing * 14, -22); ctx.stroke();
      ctx.fillStyle = '#dfe6ec';
      ctx.beginPath(); ctx.moveTo(-p.facing * 14, -22); ctx.lineTo(-p.facing * 18, -14); ctx.lineTo(-p.facing * 10, -14); ctx.closePath(); ctx.fill();
    }
    // Attack swing arc.
    if (p.attackAnim > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, state.items.spear ? 62 : 40, p.facing > 0 ? -1.1 : Math.PI - 1.1, p.facing > 0 ? 1.1 : Math.PI + 1.1);
      ctx.stroke();
    }
    ctx.restore();
    // Name tag.
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('MARA', p.x, p.y - 30 + bob);
  }

  function drawRaider(r) {
    const def = RAIDERS[r.kind];
    const t = r.wobble;
    ctx.save();
    ctx.translate(r.x, r.y + Math.sin(t) * 2);
    if (r.flash > 0) ctx.globalAlpha = 0.7;
    ctx.fillStyle = def.color;
    if (r.kind === 'hound') {
      ctx.beginPath(); ctx.ellipse(0, 0, 15, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(11, -6, 7, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(8, -12); ctx.lineTo(10, -20); ctx.lineTo(13, -12);
      ctx.moveTo(14, -12); ctx.lineTo(16, -20); ctx.lineTo(18, -11);
      ctx.fill();
      ctx.fillStyle = def.eye;
      ctx.beginPath(); ctx.arc(12, -7, 2.2, 0, Math.PI * 2); ctx.arc(16, -6, 2.2, 0, Math.PI * 2); ctx.fill();
    } else if (r.kind === 'wraith') {
      ctx.globalAlpha *= 0.85;
      ctx.beginPath();
      ctx.moveTo(0, -20);
      ctx.quadraticCurveTo(14, -14, 13, 2);
      ctx.quadraticCurveTo(8, 10, 4, 4);
      ctx.quadraticCurveTo(0, 12, -4, 4);
      ctx.quadraticCurveTo(-8, 10, -13, 2);
      ctx.quadraticCurveTo(-14, -14, 0, -20);
      ctx.fill();
      ctx.fillStyle = def.eye;
      ctx.beginPath(); ctx.arc(-4, -10, 2.5, 0, Math.PI * 2); ctx.arc(5, -10, 2.5, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.ellipse(0, 2, 20, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-8, -8, 9, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(9, -6, 8, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = def.eye;
      ctx.beginPath(); ctx.arc(-6, -9, 2.5, 0, Math.PI * 2); ctx.arc(7, -7, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#ffb84d';
    ctx.font = 'bold 10px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(def.label.toUpperCase(), r.x, r.y - 26);
    // Health pips.
    const w = 30;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(r.x - w / 2, r.y - 24, w, 3);
    ctx.fillStyle = '#e5534b';
    ctx.fillRect(r.x - w / 2, r.y - 24, (w * Math.max(0, r.hp)) / def.hp, 3);
  }

  function drawParticles(state) {
    for (const pt of state.particles) {
      if (!pt.active) continue;
      ctx.globalAlpha = Math.max(0, pt.life / pt.max);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawNight(state) {
    const d = darkness(state.phase, state.timeOfDay);
    if (d <= 0) return;
    ctx.fillStyle = `rgba(8, 18, 44, ${d})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    // Warm light pools: campfire, beacon, Mara's lantern/torch.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lights = [];
    for (const s of state.structures) {
      if (s.id === 'campfire') lights.push([s.x, s.y, 120, 'rgba(255,150,50,0.20)']);
      if (s.id === 'beacon') lights.push([s.x, s.y - 28, 100, 'rgba(255,180,60,0.18)']);
    }
    const p = state.player;
    lights.push([p.x, p.y, state.items.torch ? 130 : 70, 'rgba(255,210,90,0.16)']);
    for (const [x, y, r, c] of lights) {
      const g = ctx.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, c);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function bar(x, y, w, h, frac, color, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, x, y, w, h, 4); ctx.fill();
    ctx.fillStyle = color;
    if (frac > 0) { rr(ctx, x + 1, y + 1, (w - 2) * Math.max(0, Math.min(1, frac)), h - 2, 3); ctx.fill(); }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + h - 4);
  }

  function drawHUD(state, craftOpen) {
    const p = state.player;
    // Top-left: health + hunger.
    ctx.fillStyle = PALETTE.panel;
    rr(ctx, 10, 8, 250, 52, 8); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    rr(ctx, 10, 8, 250, 52, 8); ctx.stroke();
    bar(20, 16, 230, 16, p.health / 100, PALETTE.health, `HEALTH ${Math.ceil(p.health)}`);
    bar(20, 36, 230, 16, p.hunger / 100, PALETTE.hunger, `HUNGER ${Math.ceil(p.hunger)}`);

    // Top-center: day, phase, and a sun/moon dial.
    const phase = PHASES.find((ph) => ph.id === state.phase) ?? PHASES[0];
    ctx.fillStyle = PALETTE.panel;
    rr(ctx, 480, 8, 320, 52, 8); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    rr(ctx, 480, 8, 320, 52, 8); ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 16px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(`DAY ${state.day} — ${phase.label.toUpperCase()}`, 640, 30);
    ctx.font = '12px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(state.phase === 'night' ? 'The Drowned Pack is ashore' : 'Survive to dawn of Day 8', 640, 50);
    // Dial: a dot travelling the day arc.
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.arc(640, 30, 0, 0, 0); ctx.stroke();
    const dialX = 500 + state.timeOfDay * 280;
    ctx.fillStyle = state.phase === 'night' ? '#dfe6ec' : '#ffd23f';
    ctx.beginPath(); ctx.arc(dialX, 14, 5, 0, Math.PI * 2); ctx.fill();

    // Top-right: score + objective.
    ctx.fillStyle = PALETTE.panel;
    rr(ctx, 1020, 8, 250, 52, 8); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    rr(ctx, 1020, 8, 250, 52, 8); ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 14px ' + FONT;
    ctx.textAlign = 'right';
    ctx.fillText(`SCORE ${state.score}`, 1258, 28);
    ctx.font = '12px ' + FONT;
    ctx.fillStyle = state.beaconBuilt ? '#a8ff6a' : '#ffd23f';
    ctx.fillText(state.beaconBuilt ? 'Beacon lit — hold till dawn of Day 8' : 'Objective: build the signal beacon (C)', 1258, 48);

    // Bottom: inventory bar.
    const slots = [...RESOURCE_ORDER];
    const slotW = 62;
    const barW = slots.length * slotW + 16;
    const bx = (CANVAS_W - barW) / 2;
    const by = CANVAS_H - 44;
    ctx.fillStyle = PALETTE.panel;
    rr(ctx, bx, by, barW, 36, 8); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    rr(ctx, bx, by, barW, 36, 8); ctx.stroke();
    ctx.textAlign = 'center';
    slots.forEach((key, i) => {
      const x = bx + 8 + i * slotW + slotW / 2;
      ctx.fillStyle = RESOURCES[key].color;
      ctx.font = '15px ' + FONT;
      ctx.fillText(RESOURCES[key].icon, x - 16, by + 24);
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 13px ' + FONT;
      ctx.fillText(String(state.inv[key]), x + 8, by + 24);
    });
    // Crafted food + items strip above the inventory.
    let line = [];
    for (const id of ['roasted', 'grilled', 'dried', 'stew']) {
      if (state.food[id] > 0) line.push(`${FOODS[id].label} ×${state.food[id]}`);
    }
    if (state.items.bandage > 0) line.push(`Bandage ×${state.items.bandage}`);
    if (state.items.bell > 0) line.push(`Tide bell ×${state.items.bell}`);
    if (state.items.spear) line.push('Tide spear ✓');
    if (state.items.torch) line.push('Storm torch ✓');
    if (state.items.net) line.push('Kelp net ✓');
    if (line.length > 0) {
      ctx.fillStyle = PALETTE.panel;
      const w = Math.min(760, line.join('  ·  ').length * 6.4 + 20);
      rr(ctx, (CANVAS_W - w) / 2, by - 26, w, 20, 6); ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = '12px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(line.join('  ·  '), CANVAS_W / 2, by - 12);
    }

    // Toasts, bottom-left.
    ctx.textAlign = 'left';
    let ty = CANVAS_H - 92;
    for (const t of state.toasts) {
      if (!t.active) continue;
      ctx.globalAlpha = Math.min(1, t.life);
      ctx.fillStyle = PALETTE.panel;
      const w = ctx.measureText(t.text).width + 18;
      rr(ctx, 10, ty - 16, w, 20, 6); ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = '13px ' + FONT;
      ctx.fillText(t.text, 19, ty - 2);
      ty -= 24;
    }
    ctx.globalAlpha = 1;

    if (craftOpen) drawCraftMenu(state);
  }

  function drawCraftMenu(state) {
    ctx.fillStyle = 'rgba(6, 12, 18, 0.72)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    const w = 620;
    const h = 400;
    const x = (CANVAS_W - w) / 2;
    const y = (CANVAS_H - h) / 2;
    ctx.fillStyle = '#101c26';
    rr(ctx, x, y, w, h, 10); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    rr(ctx, x, y, w, h, 10); ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('CRAFT — 12 crafts of Greyhook Isle', CANVAS_W / 2, y + 32);
    ctx.font = '13px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press a number key to craft · C or Esc to close', CANVAS_W / 2, y + 54);
    ctx.textAlign = 'left';
    CRAFTS.forEach((c, i) => {
      const rowY = y + 78 + i * 26;
      const afford = (() => {
        for (const k of Object.keys(c.cost)) if (state.inv[k] < c.cost[k]) return false;
        return true;
      })();
      const built = c.kind === 'structure'
        ? state.structures.some((s) => s.id === c.id)
        : (c.id === 'torch' && state.items.torch) || (c.id === 'spear' && state.items.spear) || (c.id === 'net' && state.items.net);
      ctx.fillStyle = built ? '#5a6a5a' : afford ? PALETTE.text : '#8a7a5a';
      ctx.font = 'bold 14px ' + FONT;
      const cost = Object.entries(c.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
      ctx.fillText(`[${c.key}] ${c.name}`, x + 22, rowY);
      ctx.font = '13px ' + FONT;
      ctx.fillText(c.blurb, x + 190, rowY);
      ctx.textAlign = 'right';
      ctx.fillText(built ? '✓ done' : cost, x + w - 22, rowY);
      ctx.textAlign = 'left';
    });
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(6, 14, 22, 0.55)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 54px ' + FONT;
    ctx.fillText(TITLE, CANVAS_W / 2, 130);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 17px ' + FONT;
    ctx.fillText(SPEC, CANVAS_W / 2, 164);
    ctx.font = '15px ' + FONT;
    ctx.fillStyle = '#dfe6ec';
    ctx.fillText('Mara, tide-keeper of Greyhook Isle, is stranded by the spring tide.', CANVAS_W / 2, 205);
    ctx.fillText('Gather driftwood, stone, kelp and shellfish. Build a camp, cook, craft —', CANVAS_W / 2, 228);
    ctx.fillText('and when night falls, hold the shore against the Drowned Pack until the skiff comes.', CANVAS_W / 2, 251);
    ctx.font = 'bold 15px ' + FONT;
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('WASD / arrows — move    E — gather · use    Space / click — attack', CANVAS_W / 2, 300);
    ctx.fillText('C — craft (12 crafts)    Q — eat    9 — bandage    = — tide bell    P — pause', CANVAS_W / 2, 324);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 18px ' + FONT;
    const blink = Math.floor(state.animTime * 1.6) % 2 === 0;
    if (blink) ctx.fillText('— Press SPACE or CLICK to begin —', CANVAS_W / 2, 372);
    if (best > 0) {
      ctx.font = '14px ' + FONT;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`Best score on this browser: ${best}`, CANVAS_W / 2, 404);
    }
  }

  function drawEnd(state, best, won) {
    ctx.fillStyle = won ? 'rgba(10, 40, 30, 0.72)' : 'rgba(20, 8, 12, 0.72)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#a8ff6a' : '#ff8a7a';
    ctx.font = 'bold 40px ' + FONT;
    ctx.fillText(
      won ? 'THE SKIFF COMES AT DAWN' : 'THE TIDE TAKES MARA…',
      CANVAS_W / 2, 150,
    );
    ctx.fillStyle = PALETTE.text;
    ctx.font = '16px ' + FONT;
    ctx.fillText(
      won
        ? 'Seven nights held. The beacon burned, the Pack broke, and Greyhook lets her go.'
        : 'Greyhook Isle keeps its tide-keeper. The Drowned Pack drifts back into the dark.',
      CANVAS_W / 2, 190,
    );
    ctx.font = 'bold 18px ' + FONT;
    ctx.fillText(
      `Days survived: ${state.day - (won ? 1 : 0)}   ·   Crafts: ${state.craftsMade}   ·   Raiders driven off: ${state.raidersBeaten}   ·   Score: ${state.score}`,
      CANVAS_W / 2, 240,
    );
    if (state.score > best) {
      ctx.fillStyle = '#ffd23f';
      ctx.fillText('New best score!', CANVAS_W / 2, 272);
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 17px ' + FONT;
    const blink = Math.floor(state.animTime * 1.6) % 2 === 0;
    if (blink) ctx.fillText('— Press SPACE or CLICK to play again —', CANVAS_W / 2, 322);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(6, 12, 18, 0.6)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 34px ' + FONT;
    ctx.fillText('PAUSED', CANVAS_W / 2, 220);
    ctx.font = '16px ' + FONT;
    ctx.fillText('P or Esc to resume · the tide waits for no one', CANVAS_W / 2, 256);
  }

  function draw(state, screen, best, craftOpen, hint) {
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    drawSea(state);
    drawIsland(state);
    for (const p of DECOR.palms) drawPalm(p);
    for (const n of state.nodes) drawNode(n, state.animTime);
    for (const s of state.structures) if (s.id) drawStructure(s, state);
    // Camp marker: a ring of shells where Mara made her stand.
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.ellipse(CAMP.x, CAMP.y, 92, 52, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    for (const r of state.raiders) if (r.active) drawRaider(r);
    drawPlayer(state);
    drawParticles(state);
    drawNight(state);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    drawHUD(state, craftOpen);
    // Context prompt above the inventory.
    if (screen === SCREEN_PLAY && hint && !craftOpen) {
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 14px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(hint, CANVAS_W / 2, CANVAS_H - 52);
    }
    if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawEnd(state, best, false);
    else if (screen === SCREEN_WIN) drawEnd(state, best, true);
  }

  return { draw };
}

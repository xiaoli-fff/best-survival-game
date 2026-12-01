// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, game over and won.
// Controls: WASD/arrows move, E gather/use, Space or click attack, C craft, Q eat,
// 9 bandage, = tide bell, M mute, P pause.
//
// ?seed=N fixes the island's layout. ?shot=title|gather|build|night (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BELL, EVENT_BUILD, EVENT_COOK, EVENT_CRAFT, EVENT_DAWN, EVENT_EAT, EVENT_GATHER, EVENT_HIT, EVENT_NIGHT, EVENT_OVER, EVENT_RAIDER_DOWN, EVENT_WIN } from './world.js';
import {
  ACTION_BANDAGE, ACTION_BELL, ACTION_CONFIRM, ACTION_CRAFT_MENU,
  ACTION_EAT, ACTION_GATHER, ACTION_MUTE, ACTION_PAUSE, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false, '');
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let craftOpen = false;
  let muted = false;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    craftOpen = false;
    screen = SCREEN_PLAY;
    announce('Playing. Mara is stranded on Greyhook Isle. Survive 7 days.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (won) { audio.win(); announce(`Rescued! Score ${world.state.score}.`); }
    else { audio.over(); announce(`The tide takes Mara. Score ${world.state.score}. Best ${best}.`); }
  }

  function handleEvents(events) {
    if (events & EVENT_GATHER) audio.gather();
    if (events & EVENT_COOK) audio.cook();
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_RAIDER_DOWN) audio.raiderDown();
    if (events & EVENT_NIGHT) { audio.night(); announce('Night falls. The Drowned Pack comes ashore.'); }
    if (events & EVENT_DAWN) audio.dawn();
    if (events & EVENT_BELL) audio.bell();
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function handleActions(actions, craftId, click) {
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) { screen = SCREEN_PAUSED; craftOpen = false; announce('Paused.'); }
      else if (screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; announce('Playing.'); }
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_CRAFT_MENU) {
      craftOpen = !craftOpen;
      announce(craftOpen ? 'Craft menu open.' : 'Craft menu closed.');
    }
    if (craftId) {
      // The same key crafts when the menu is open and uses the item when it is not.
      if (craftOpen) {
        const events = world.craft(craftId);
        handleEvents(events);
      } else if (craftId === 'bandage') {
        handleEvents(world.useItem('bandage'));
      } else if (craftId === 'bell') {
        handleEvents(world.useItem('bell'));
      }
    }
    if (click) {
      // A click attacks toward the click: face it (the swing itself runs in step()).
      const p = world.state.player;
      p.facing = click.x >= p.x ? 1 : -1;
    }
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { x: 0, y: 0 }, null, true);
      return;
    }
    // One-shot actions are consumed here, once per frame, so a press is never lost.
    const act = {
      gather: Boolean(actions & ACTION_GATHER),
      attack: Boolean(actions & ACTION_CONFIRM),
      eat: Boolean(actions & ACTION_EAT),
      bandage: Boolean(actions & ACTION_BANDAGE),
      bell: Boolean(actions & ACTION_BELL),
      interact: Boolean(actions & ACTION_GATHER),
    };
    const events = world.step(STEP, input.move(), act, false);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    const craftId = input.takeCraft();
    const click = input.takeClick();
    handleActions(actions, craftId, click);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let pending = actions;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(pending);
        pending = 0; // one-shot actions fire on the first fixed step only
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, craftOpen, world.contextHint());
  }

  // Leaving the tab pauses a running game rather than letting the Pack hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      craftOpen = false;
      announce('Paused.');
    }
  });

  announce('Greyhook Isle. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

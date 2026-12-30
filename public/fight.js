// The show after the reveal. It only plays back what the server has already decided,
// lasts about three seconds and can be skipped at any moment.
import { CARDS, cardFace } from "./cards.js";
import { monsterById, monsterSrc } from "./monsters.js";
import { play } from "./sound.js";

const FLIP_MS = 400;
const FLIGHT_MS = 340;
/** From this many cards between the lowest and the highest, the counter cracks. */
export const WIDE_SPREAD = 3;

/** Ids in the order their cards turn: unsure, the middle from low to high, the lowest, the highest. */
export function flipOrder(players, { low, high }) {
  const weight = ({ vote }) => {
    if (vote === "?") return -1;
    if (low !== high && vote === String(low)) return 100;
    if (low !== high && vote === String(high)) return 101;
    return Number(vote);
  };
  return players.filter((p) => p.vote !== null).sort((a, b) => weight(a) - weight(b)).map((p) => p.id);
}

export const flipStep = (count) => Math.min(110, 700 / count);

/** How many cards of the deck lie between the lowest and the highest one played. */
export function spreadOf({ low, high }) {
  const place = (value) => CARDS.findIndex((card) => card.value === String(value));
  return low === null ? 0 : place(high) - place(low);
}

let current = null;

export function stopFight() {
  current?.stop();
}

/**
 * With `decided` it is only the final blow, dealt by the keeper's card.
 * `cards` holds { slot, value } in the order they turn. The game element gets the classes
 * "suspense" until the cards are turned, "fighting" until the end and "impact" from the outcome on.
 */
export function startFight(game, { fight, summary, cards, decided = false }) {
  stopFight();
  const arena = game.querySelector("#arena");
  const monster = game.querySelector("#arena-monster");
  const banner = game.querySelector("#arena-banner");
  const effects = game.querySelector("#arena-effects");
  const stage = game.querySelector("#stage");
  const timers = [];
  const listening = new AbortController();
  const at = (ms, action) => timers.push(setTimeout(action, ms));

  const stop = () => {
    if (current?.stop !== stop) return;
    current = null;
    timers.forEach(clearTimeout);
    listening.abort();
    for (const animation of monster.getAnimations()) animation.cancel();
    effects.replaceChildren();
    arena.hidden = true;
    stage.classList.remove("shake");
    game.classList.remove("suspense", "fighting", "impact");
  };
  current = { stop };
  document.addEventListener("pointerdown", stop, { signal: listening.signal });
  document.addEventListener("keydown", (event) => event.key === "Escape" && stop(), { signal: listening.signal });

  const wide = spreadOf(summary) >= WIDE_SPREAD;
  const attackers = cards.filter((card) => card.value !== "?");
  const turned = decided ? 250 : cards.length * flipStep(cards.length) + FLIP_MS;
  const attack = turned + 200;
  const step = attackers.length > 1 ? Math.min(110, 330 / (attackers.length - 1)) : 0;
  const outcome = fight.monster ? attack + FLIGHT_MS + step * (attackers.length - 1) : turned + 150;

  monster.src = monsterSrc(null);
  new Image().src = monsterSrc(fight.monster); // Fetch it now, so that it appears on time.
  banner.textContent = "";
  arena.className = "arena";
  arena.hidden = false;
  game.classList.remove("impact");
  game.classList.toggle("suspense", !decided);
  game.classList.add("fighting");
  if (!decided) play("drums", turned / 1000);
  monster.animate(
    [{ transform: "translateY(40%) scale(0.4)", opacity: 0 }, { transform: "none", opacity: 1 }],
    { duration: 350, easing: "ease-out" },
  );

  at(turned, () => {
    game.classList.remove("suspense");
    for (const { slot, value } of cards) if (value === "?") smoke(effects, centre(slot), 3, 70);
    if (!fight.monster) return;
    monster.src = monsterSrc(fight.monster);
    banner.textContent = monsterById(fight.monster).name;
    play("appear", fight.monster);
    monster.animate(
      [{ transform: "scale(0.75)", filter: "brightness(4)" }, { transform: "scale(1.15)" }, { transform: "none", filter: "none" }],
      { duration: 300, easing: "ease-out" },
    );
  });

  if (fight.monster) {
    attackers.forEach(({ slot, value }, i) => {
      at(attack + i * step, () => throwAt(effects, slot, value, centre(monster)));
      at(attack + i * step + FLIGHT_MS, () => {
        play("hit");
        monster.animate(
          [{ transform: "none" }, { transform: `translate(${i % 2 ? 5 : -5}%, 2%) rotate(${i % 2 ? 5 : -5}deg)`, filter: "brightness(1.7)" }, { transform: "none" }],
          { duration: 160 },
        );
      });
    });
  }

  at(outcome, () => {
    game.classList.add("impact");
    if (!fight.monster) {
      banner.textContent = "Lost in the fog";
      arena.classList.add("fog");
      play("fog");
      smoke(effects, centre(monster), 9, 170);
      monster.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, fill: "forwards" });
    } else if (fight.slain) {
      banner.textContent = "Critical hit!";
      arena.classList.add("slain");
      play("slain");
      coins(effects);
      monster.animate(
        [
          { transform: "scale(1.2)", filter: "brightness(5)" },
          { transform: "scale(1.1) rotate(-8deg)", filter: "none", offset: 0.25 },
          { transform: "translateY(60%) rotate(80deg) scale(0.7)", opacity: 0 },
        ],
        { duration: 850, easing: "ease-in", fill: "forwards" },
      );
    } else {
      banner.textContent = "It still stands!";
      arena.classList.add("stands");
      play("stands", fight.monster);
      if (wide) play("crack");
      monster.animate(
        [{ transform: "none" }, { transform: "scale(1.35) translateY(4%)", offset: 0.3 }, { transform: "scale(1.3) translateY(4%)", offset: 0.6 }, { transform: "none" }],
        { duration: 700, easing: "ease-out" },
      );
    }
    if (wide || summary.high === 13) stage.classList.add("shake");
  });
  at(outcome + 1000, stop);
}

function centre(element) {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2, width, height };
}

/** Adds an element with its centre at the given place on the screen. */
function put(effects, element, { x, y }, width, height) {
  Object.assign(element.style, { left: `${x - width / 2}px`, top: `${y - height / 2}px`, width: `${width}px`, height: `${height}px` });
  effects.append(element);
  return element;
}

function throwAt(effects, slot, value, target) {
  const from = centre(slot);
  const card = put(effects, cardFace(value, { small: true }), from, from.width, from.height);
  card.animate(
    [{ transform: "none" }, { transform: `translate(${target.x - from.x}px, ${target.y - from.y}px) rotate(540deg) scale(0.6)` }],
    { duration: FLIGHT_MS, easing: "ease-in" },
  ).onfinish = () => card.remove();
}

function smoke(effects, place, puffs, size) {
  for (let i = 0; i < puffs; i++) {
    const puff = put(effects, document.createElement("i"), place, size, size);
    puff.className = "puff";
    const dx = (Math.random() - 0.5) * size * 1.6;
    puff.animate(
      [{ transform: "scale(0.3)", opacity: 0.9 }, { transform: `translate(${dx}px, ${-size * Math.random()}px) scale(1.7)`, opacity: 0 }],
      { duration: 700 + Math.random() * 200, easing: "ease-out", fill: "forwards" },
    );
  }
}

function coins(effects) {
  const { innerWidth: width, innerHeight: height } = window;
  for (let i = 0; i < 44; i++) {
    const coin = put(effects, document.createElement("i"), { x: Math.random() * width, y: -30 }, 24, 24);
    coin.className = "coin";
    coin.animate(
      [{ transform: "none" }, { transform: `translateY(${height + 60}px) rotateY(${900 + Math.random() * 900}deg)` }],
      { duration: 600 + Math.random() * 350, delay: Math.random() * 250, easing: "ease-in", fill: "forwards" },
    );
  }
}

// The lowest and the highest card step forward and get the same time to speak.
import { cardFace } from "./cards.js";
import { heroById, heroImage } from "./heroes.js";
import { play } from "./sound.js";

let timer = 0;
let shown = null;

/** Who speaks now: "low", "high", or null when both turns are over. */
export const currentSpeaker = () => shown?.speaker ?? null;

export function hideDuel(panel) {
  clearInterval(timer);
  shown = null;
  panel.hidden = true;
}

export function showDuel(panel, state, onTurn) {
  const { duel } = state;
  if (!duel) return hideDuel(panel);
  const player = (id) => state.players.find((p) => p.id === id);
  const sides = { low: player(duel.lowId), high: player(duel.highId) };
  const key = `${state.round}.${state.attempt}.${duel.lowId}.${duel.highId}`;
  if (shown?.key !== key) {
    panel.querySelector(".duelists").replaceChildren(...Object.entries(sides).map(duelist));
    shown = { key, speaker: undefined };
  }
  shown.startedAt = performance.now() - duel.elapsedMs;
  panel.hidden = false;

  const tick = () => {
    const elapsed = performance.now() - shown.startedAt;
    const speaker = elapsed < duel.turnMs ? "low" : elapsed < duel.turnMs * 2 ? "high" : null;
    const left = speaker ? duel.turnMs - (elapsed % duel.turnMs) : 0;
    panel.querySelector("#duel-time").textContent = speaker ? Math.ceil(left / 1000) : "0";
    panel.querySelector("#duel-left").style.setProperty("scale", `${left / duel.turnMs} 1`);
    if (shown.speaker === speaker) return;
    shown.speaker = speaker;
    // Only this line is read out by screen readers, once per turn.
    panel.querySelector("#duel-turn").textContent = speaker ? `${sides[speaker].tag}, why ${sides[speaker].vote}?` : "Time is up. Talk it over.";
    for (const side of panel.querySelectorAll(".duelist")) side.classList.toggle("speaking", side.dataset.side === speaker);
    play("bell");
    onTurn();
  };
  clearInterval(timer);
  timer = setInterval(tick, 200);
  tick();
}

function duelist([side, player]) {
  const element = document.createElement("div");
  element.className = "duelist";
  element.dataset.side = side;
  const portrait = heroImage(player.hero);
  portrait.alt = heroById(player.hero)?.name ?? "";
  const tag = document.createElement("span");
  tag.className = "tag";
  tag.textContent = player.tag;
  element.append(portrait, cardFace(player.vote, { small: true }), tag);
  return element;
}

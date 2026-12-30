import { CARDS, cardBack, cardFace } from "./cards.js";
import { Connection } from "./connection.js";
import { currentSpeaker, hideDuel, showDuel } from "./duel.js";
import { flipOrder, flipStep, spreadOf, startFight, stopFight, WIDE_SPREAD } from "./fight.js";
import { HEROES, heroById, heroImage } from "./heroes.js";
import { monsterById, monsterSrc } from "./monsters.js";
import { play, setSound } from "./sound.js";

const $ = (id) => document.getElementById(id);
const CODE = /^[2-9A-HJKMNP-Z]{6}$/;

let connection = null;
let state = null;
let seated = false;
let toastTimer = 0;
let lastThrowOrigin = null;

// ---------- Storage (may be blocked by browser policy) ----------

function load(store, key) {
  try {
    return window[store].getItem(key);
  } catch {
    return null;
  }
}
function save(store, key, value) {
  try {
    if (value === null) window[store].removeItem(key);
    else window[store].setItem(key, value);
  } catch {
    // The game still works; a refresh will just ask for the tag again.
  }
}

// ---------- Home ----------

function codeFromPath() {
  const match = /^\/t\/([^/]+)\/?$/.exec(location.pathname);
  const code = match?.[1].toUpperCase();
  return code && CODE.test(code) ? code : null;
}

function showHome(error = "") {
  connection?.stop();
  connection = null;
  state = null;
  seated = false;
  stopFight();
  hideDuel($("duel"));
  $("trophies").close();
  const code = codeFromPath();
  $("game").hidden = true;
  $("home").hidden = false;
  $("code-field").hidden = code !== null;
  $("other-table").hidden = code === null;
  $("code").value = code ?? "";
  $("tag").value ||= load("localStorage", "tag") ?? "";
  $("home-error").textContent = error;
  $("join-button").disabled = false;
  document.title = "Sprint Tavern";
  updateJoinLabel();
  refreshTaken();
  $("tag").focus();
}

function updateJoinLabel() {
  const code = $("code").value.trim().toUpperCase();
  $("join-button").textContent = code ? `Join table ${code}` : "Open a new table";
}

function buildHeroes() {
  for (const { id, name, color } of HEROES) {
    const label = document.createElement("label");
    label.className = "hero";
    label.style.setProperty("--color", color);
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "hero";
    radio.value = id;
    radio.addEventListener("change", showHero);
    const caption = document.createElement("span");
    caption.textContent = name;
    label.append(radio, heroImage(id), caption);
    $("heroes").append(label);
  }
}

const heroRadios = () => [...$("heroes").querySelectorAll("input")];
const chosenHero = () => heroRadios().find((radio) => radio.checked)?.value ?? null;

function showHero() {
  const hero = heroById(chosenHero());
  if (!hero) return;
  $("niche-hero").src = `/heroes/${hero.id}.svg`;
  $("niche-name").textContent = hero.name;
  $("niche-title").textContent = hero.title;
  $("niche-line").textContent = hero.line;
}

function markTaken(taken) {
  const radios = heroRadios();
  for (const radio of radios) {
    radio.disabled = taken.includes(radio.value);
    if (radio.disabled) radio.checked = false;
    radio.parentElement.lastElementChild.textContent = radio.disabled ? "Taken" : heroById(radio.value).name;
  }
  if (!chosenHero()) {
    const free = radios.filter((radio) => !radio.disabled);
    const favourite = free.find((radio) => radio.value === load("localStorage", "hero"));
    (favourite ?? free[Math.floor(Math.random() * free.length)]).checked = true;
  }
  showHero();
}

/** Greys out heroes already seated at the table the visitor is about to join. */
async function refreshTaken() {
  const code = codeFromPath() ?? $("code").value.trim().toUpperCase();
  if (!CODE.test(code)) return markTaken([]);
  try {
    const response = await fetch(`/api/rooms/${code}/heroes`);
    if (seated) return;
    if (response.status === 404) {
      $("home-error").textContent = "That table does not exist or has already closed.";
      markTaken([]);
    } else if (response.ok) {
      markTaken((await response.json()).taken);
    }
  } catch {
    markTaken([]); // The server checks again when joining.
  }
}

async function submitJoin(event) {
  event.preventDefault();
  const tag = $("tag").value.trim();
  let code = $("code").value.trim().toUpperCase();
  $("home-error").textContent = "";
  if (!tag) {
    $("home-error").textContent = "Pick a tag first.";
    return;
  }
  if (code && !CODE.test(code)) {
    $("home-error").textContent = "Table codes have 6 letters and digits. Check the invite.";
    return;
  }
  $("join-button").disabled = true;
  if (!code) {
    try {
      const response = await fetch("/api/rooms", { method: "POST" });
      if (!response.ok) throw new Error(String(response.status));
      ({ code } = await response.json());
    } catch {
      $("home-error").textContent = "Could not open a table. Check your connection and try again.";
      $("join-button").disabled = false;
      return;
    }
  }
  const hero = chosenHero();
  save("localStorage", "tag", tag);
  save("localStorage", "hero", hero);
  if (codeFromPath() !== code) history.pushState(null, "", `/t/${code}`);
  enter(code, tag, hero);
}

function newToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

function enter(code, tag, hero) {
  const token = load("sessionStorage", `token:${code}`) ?? newToken();
  connection = new Connection(code, { tag, hero, token }, {
    onState(next) {
      if (!seated) {
        seated = true;
        save("sessionStorage", `token:${code}`, token);
        save("sessionStorage", `tag:${code}`, tag);
        save("sessionStorage", `hero:${code}`, hero);
        $("home").hidden = true;
        $("game").hidden = false;
        $("seats").replaceChildren();
        $("task-input").value = next.task;
      }
      $("connection").hidden = true;
      render(next);
    },
    onReaction: showReaction,
    onError(message) {
      if (seated) toast(message);
      else showHome(message);
    },
    onReconnecting({ blocked }) {
      const text = blocked
        ? "Cannot open a live connection. Your company network may be blocking WebSockets. Still trying."
        : "Connection lost. Reconnecting.";
      $("connection").textContent = text;
      $("connection").hidden = false;
      if (!seated) $("home-error").textContent = text;
    },
    onClosed(reason) {
      forget(code);
      history.replaceState(null, "", "/");
      showHome({
        4004: "That table does not exist or has already closed.",
        4010: "The table closed after a long time without play.",
        4011: "",
      }[reason]);
    },
  });
}

function forget(code) {
  save("sessionStorage", `token:${code}`, null);
  save("sessionStorage", `tag:${code}`, null);
  save("sessionStorage", `hero:${code}`, null);
}

// ---------- Table ----------

const still = () => document.documentElement.classList.contains("still");
/** The keeper leads without estimating, unless they chose to join in. */
const onlyLeads = (s, player) => player.id === s.hostId && !s.keeperPlays;
/** After a disagreement the keeper's cards choose the final estimate. */
const canDecide = (s) => s.hostId === s.youId && s.revealed && !s.duel && (!s.fight.slain || s.decision !== null);
const me = (s) => s.players.find((p) => p.id === s.youId);

function render(next) {
  const previous = state;
  state = next;
  const isHost = next.hostId === next.youId;
  const voted = next.players.filter((p) => p.voted).length;
  $("front").classList.toggle("leading", onlyLeads(next, me(next)) && !canDecide(next));

  document.title = next.task ? `${next.task} | Sprint Tavern` : "Sprint Tavern";
  $("room-code").textContent = next.code;
  $("round").textContent = next.round;
  $("attempt").textContent = next.attempt > 1 ? `, vote ${next.attempt}` : "";
  $("task-form").hidden = !isHost;
  $("task-name").hidden = isHost;
  $("task-name").textContent = next.task || "Waiting for the keeper to name a task";
  if (document.activeElement !== $("task-input") || previous?.round !== next.round) {
    $("task-input").value = next.task;
  }

  // Anything but a change at the same revealed table ends the show.
  if (!next.revealed || next.duel || previous?.round !== next.round || previous.attempt !== next.attempt) stopFight();
  $("counters").classList.toggle("cracked", next.revealed && !next.fight.slain && spreadOf(next.summary) >= WIDE_SPREAD);
  renderActions(next, voted);
  renderSeats(next, previous);
  renderLair(next);
  renderTrophies(next);
  showDuel($("duel"), next, () => renderActions(state, voted));
  renderVerdict(next, voted);
  renderHand(next);
}

function renderActions(s, voted) {
  const survived = s.revealed && !s.fight.slain;
  $("host-actions").hidden = s.hostId !== s.youId;
  $("reveal").hidden = s.revealed;
  $("reveal").disabled = voted === 0;
  $("pass").hidden = !s.duel;
  $("pass").textContent = currentSpeaker() === "low" ? "Next speaker" : "Finish";
  // One main button at a time: first hear both sides, then vote again. The rest stays in reach.
  const canExplain = survived && !s.duel && s.summary.low !== s.summary.high;
  const explainFirst = canExplain && !s.discussed;
  $("start-duel").hidden = !canExplain;
  $("start-duel").textContent = s.discussed ? "Let them explain again" : "Let them explain (1 min)";
  $("start-duel").className = explainFirst ? "primary" : "quiet";
  $("again").hidden = !survived || s.duel !== null;
  $("again").className = explainFirst ? "quiet" : "primary";
  $("next").hidden = !s.revealed || s.duel !== null;
  $("next").textContent = survived ? "Skip without estimate" : "Next task";
  $("next").className = survived ? "quiet" : "primary";
  const step = !s.revealed ? 0 : survived ? 1 : 2;
  [...$("steps").children].forEach((item, i) => {
    item.classList.toggle("done", i < step);
    if (i === step) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  });
  $("keeper-plays").hidden = s.revealed; // The choice belongs to the time when cards are played.
  $("keeper-plays").textContent = s.keeperPlays ? "Only lead" : "Estimate too";
}

function renderLair(s) {
  const monster = monsterById(s.fight?.monster);
  const lair = $("lair");
  lair.classList.toggle("slain", Boolean(s.fight?.slain));
  lair.classList.toggle("unknown", !monster);
  if (!$("lair-monster").src.endsWith(monsterSrc(monster?.id))) $("lair-monster").src = monsterSrc(monster?.id);
  $("lair-name").textContent = monster?.name ?? "Something stirs";
  $("lair-title").textContent = monster?.title ?? "";
  $("lair-status").textContent =
    monster ? (s.fight.slain ? "Slain" : "Still standing")
    : s.revealed ? "It slipped away in the fog"
    : s.attempt > 1 ? "It is back for another fight"
    : "How big is it?";
}

function renderTrophies(s) {
  $("trophy-count").textContent = s.trophies.length;
  const points = s.trophies.reduce((sum, trophy) => sum + trophy.estimate, 0);
  $("trophies-total").textContent = s.trophies.length
    ? `${s.trophies.length} slain, worth ${points} ${points === 1 ? "point" : "points"} in all.`
    : "Nothing here yet. A monster falls when everyone plays the same number, or when the keeper decides.";
  $("trophy-list").replaceChildren(...s.trophies.map(({ round, task, monster, estimate }) => {
    const item = document.createElement("li");
    const image = document.createElement("img");
    image.src = monsterSrc(monster);
    image.alt = monsterById(monster).name;
    const name = document.createElement("b");
    name.textContent = task || `Round ${round}`;
    const value = document.createElement("span");
    value.textContent = estimate;
    item.append(image, name, value);
    return item;
  }));
}

function renderSeats(next, previous) {
  const list = $("seats");
  const known = new Map([...list.children].map((el) => [el.dataset.id, el]));
  const justRevealed = next.revealed && previous && !previous.revealed;
  const newVote = previous?.round !== next.round || previous.attempt !== next.attempt;
  const order = next.revealed ? flipOrder(next.players, next.summary) : [];
  const someonePlayed = next.players.some((p) => p.voted);

  for (const player of next.players) {
    let seat = known.get(player.id);
    known.delete(player.id);
    if (!seat) {
      seat = document.createElement("li");
      seat.className = "seat";
      seat.dataset.id = player.id;
      seat.innerHTML = '<div class="slot"></div><div class="plate"><span class="tag"></span><div class="badges"><span class="extreme"></span><span class="role"></span></div></div>';
      seat.prepend(heroImage(player.hero));
      list.append(seat);
    }
    const isYou = player.id === next.youId;
    const portrait = seat.firstElementChild;
    if (!portrait.src.endsWith(`/${player.hero}.svg`)) portrait.src = `/heroes/${player.hero}.svg`;
    portrait.alt = heroById(player.hero)?.name ?? "";
    const isKeeper = player.id === next.hostId;
    const leads = onlyLeads(next, player) && !player.voted;
    seat.classList.toggle("you", isYou);
    seat.classList.toggle("keeper", leads);
    seat.classList.toggle("away", !player.connected);
    seat.querySelector(".tag").textContent = player.tag;
    const roles = [isYou && "You", isKeeper && "Keeper", !player.connected && "Away"];
    seat.querySelector(".role").textContent = roles.filter(Boolean).join(", ");

    const slot = seat.querySelector(".slot");
    let card = slot.firstElementChild;
    const before = previous?.players.find((p) => p.id === player.id);
    const swapped = isYou && before?.vote !== player.vote;
    if (card && (!player.voted || swapped || newVote)) {
      card.remove();
      card = null;
    }
    if (player.voted && !card) {
      card = document.createElement("div");
      card.className = "played";
      card.append(cardBack());
      slot.append(card);
      if (previous) {
        throwCard(card, isYou ? lastThrowOrigin : null);
        play("card");
      }
    }
    if (card && next.revealed && !card.classList.contains("revealed")) {
      card.append(cardFace(player.vote, { small: true }));
      card.style.setProperty("--delay", justRevealed ? `${order.indexOf(player.id) * flipStep(order.length)}ms` : "0ms");
      card.getBoundingClientRect(); // Commit the face-down state so the flip animates.
      card.classList.add("revealed");
    }
    slot.setAttribute("role", "img");
    slot.setAttribute(
      "aria-label",
      leads ? "Leads the fight" : next.revealed ? (player.voted ? `Played ${player.vote}` : "Did not play") : player.voted ? "Card played" : "Thinking",
    );
    // The longer the others wait, the more restless the hero gets (see style.css).
    seat.classList.toggle("thinking", someonePlayed && !next.revealed && !player.voted && !leads && player.connected);
    const extreme = isExtreme(next, player, "low") ? "Lowest" : isExtreme(next, player, "high") ? "Highest" : "";
    seat.querySelector(".extreme").textContent = extreme && `${extreme} ${player.vote}`;
    seat.classList.toggle("low", isExtreme(next, player, "low"));
    seat.classList.toggle("high", isExtreme(next, player, "high"));
  }
  for (const gone of known.values()) gone.remove();
  arrangeSeats();

  const decided = next.decision !== null && previous && !newVote && previous.decision !== next.decision;
  if ((justRevealed || decided) && !still() && !document.hidden) {
    const slots = new Map([...list.children].map((el) => [el.dataset.id, el.querySelector(".slot")]));
    if (decided) {
      const value = next.decision;
      const summary = { low: Number(value), high: Number(value) };
      startFight($("game"), { fight: next.fight, summary, cards: [{ slot: slots.get(next.hostId), value }], decided });
      return;
    }
    const cards = order.map((id) => ({ slot: slots.get(id), value: next.players.find((p) => p.id === id).vote }));
    startFight($("game"), { fight: next.fight, summary: next.summary, cards });
  }
}

/** From the seat to the monster, wherever it is now: in the lair or in the middle of a fight. */
function throwTomato(emote) {
  const box = emote.getBoundingClientRect();
  const goal = ($("arena").hidden ? $("lair-monster") : $("arena-monster")).getBoundingClientRect();
  const size = Math.max(36, box.width);
  const spot = (at, src) => {
    const image = document.createElement("img");
    image.className = "flying";
    image.src = src;
    image.alt = "";
    Object.assign(image.style, { left: `${at.x - size / 2}px`, top: `${at.y - size / 2}px`, width: `${size}px` });
    $("game").append(image);
    return image;
  };
  const from = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  const to = {
    x: goal.left + goal.width * (0.3 + Math.random() * 0.4),
    y: goal.top + goal.height * (0.3 + Math.random() * 0.4),
  };
  emote.remove();
  const tomato = spot(from, "/emotes/tomato.svg");
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  tomato.animate(
    [{ transform: "none" }, { transform: `translate(${dx / 2}px, ${dy / 2 - 90}px) rotate(300deg) scale(1.2)` }, { transform: `translate(${dx}px, ${dy}px) rotate(600deg) scale(0.7)` }],
    { duration: 520, easing: "linear" },
  ).onfinish = () => {
    tomato.remove();
    play("tomato");
    const splat = spot(to, "/emotes/splat.svg");
    splat.animate(
      [{ transform: "scale(0.3)" }, { transform: "scale(1.25)", offset: 0.08 }, { transform: "none", opacity: 1, offset: 0.6 }, { transform: "translateY(24px)", opacity: 0 }],
      { duration: 1500 },
    ).onfinish = () => splat.remove();
  };
}

function showReaction({ playerId, reaction, roll }) {
  const player = state?.players.find((p) => p.id === playerId);
  const seat = [...$("seats").children].find((el) => el.dataset.id === playerId);
  if (!player || !seat) return;
  seat.querySelector(".emote")?.remove();
  const emote = document.createElement("div");
  emote.className = `emote ${reaction}`;
  if (reaction === "cry") {
    emote.textContent = heroById(player.hero)?.cry ?? "";
  } else {
    const image = document.createElement("img");
    image.src = `/emotes/${reaction}.svg`;
    image.alt = "";
    emote.append(image);
    if (roll !== null) {
      const number = document.createElement("b");
      number.textContent = roll;
      emote.append(number);
    }
  }
  seat.append(emote);
  if (reaction === "tomato" && !still()) {
    throwTomato(emote);
    return;
  }
  play(reaction);
  if (reaction === "pound" && !still()) {
    // The whole bar feels it.
    for (const slot of $("seats").querySelectorAll(".slot")) {
      slot.animate([{ transform: "none" }, { transform: `translateY(-9px) rotate(${Math.random() * 6 - 3}deg)` }, { transform: "none" }], { duration: 220, iterations: 2 });
    }
  }
  setTimeout(() => emote.remove(), 2400);
}

/** Splits the team into even rows, each behind its own counter. */
function arrangeSeats() {
  const count = $("seats").children.length;
  if (!count) return;
  const width = window.innerWidth;
  const fits = width < 480 ? 3 : width < 760 ? 4 : count > 18 && width > 1200 ? 8 : 6;
  const rows = Math.ceil(count / fits);
  $("stage").style.setProperty("--rows", rows);
  $("stage").style.setProperty("--per-row", Math.ceil(count / rows));
}

function isExtreme(s, player, end) {
  const summary = s.summary;
  return Boolean(summary && summary.low !== summary.high && player.vote === String(summary[end]));
}

function throwCard(card, origin) {
  const target = card.getBoundingClientRect();
  const from = origin ?? { left: target.left + (Math.random() - 0.5) * 300, top: -target.height };
  card.style.setProperty("--dx", `${from.left - target.left}px`);
  card.style.setProperty("--dy", `${from.top - target.top}px`);
  card.style.setProperty("--tilt", `${Math.round(Math.random() * 8 - 4)}deg`);
  card.classList.add("thrown");
}

function renderVerdict(s, voted) {
  const main = $("verdict-main");
  const detail = $("verdict-detail");
  if (!s.revealed) {
    const team = s.players.filter((p) => !onlyLeads(s, p));
    const waiting = team.filter((p) => !p.voted).map((p) => p.tag);
    main.textContent = `${voted} of ${team.length} played`;
    detail.textContent =
      s.players.length === 1 ? "You are alone in the tavern. Copy the invite link and share it with your team."
      : waiting.length === 0 ? "Every card is on the bar."
      : waiting.length <= 3 ? `Waiting for ${waiting.join(", ")}`
      : `Waiting for ${waiting.length} players`;
    return;
  }
  const { average, low, high, consensus } = s.summary;
  if (s.decision !== null) {
    main.textContent = `Final estimate ${s.decision}`;
    detail.textContent = `The keeper decided. ${average === null ? "Nobody played a number." : `The average was ${average}.`}`;
    return;
  }
  const names = (value) => s.players.filter((p) => p.vote === String(value)).map((p) => p.tag).join(", ");
  if (average === null) {
    main.textContent = "No estimate";
    detail.textContent = "Nobody played a number. Talk the task through and play again.";
  } else if (consensus) {
    main.textContent = `Everyone says ${low}`;
    detail.textContent = `The table agrees. ${monsterById(s.fight.monster)?.name ?? "The monster"} is slain.`;
  } else {
    main.textContent = `Average ${average}`;
    detail.textContent = low === high ? "Someone is not sure. Ask what is unclear." : `Lowest ${low}: ${names(low)}. Highest ${high}: ${names(high)}.`;
  }
}

function buildHand() {
  for (const { value, name } of CARDS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "card";
    button.dataset.value = value;
    button.setAttribute("aria-label", value === "?" ? `Not sure, ${name}` : `${value}, ${name}`);
    button.append(cardFace(value));
    button.addEventListener("click", () => {
      const { left, top } = button.getBoundingClientRect();
      lastThrowOrigin = { left, top };
      if (canDecide(state)) act({ type: "decide", card: value });
      else act({ type: "vote", card: me(state).vote === value ? null : value });
    });
    $("hand").append(button);
  }
}

/** What is going on after the reveal, for the keeper and for the team. */
function guidance(s) {
  const isHost = s.hostId === s.youId;
  if (s.decision !== null && isHost) return "Decided. Pick another card to change it, or go to the next task.";
  if (s.fight.slain) return isHost ? "The estimate is set. Go to the next task when everyone is ready." : "The estimate is set. Waiting for the next task.";
  const tag = (id) => s.players.find((p) => p.id === id)?.tag;
  if (s.duel) return `${tag(s.duel.lowId)} explains, then ${tag(s.duel.highId)}.`;
  const { low, high } = s.summary;
  if (low === high) return isHost ? "Someone is not sure. Clear it up, then vote again." : "Clear up what is unsure. The keeper calls the next vote.";
  if (s.discussed) return isHost ? "Heard enough? Vote again or decide." : "Talk it over. The keeper calls the next vote.";
  const says = (value) => {
    const tags = s.players.filter((p) => p.vote === String(value)).map((p) => p.tag);
    return tags.length === 1 ? `${tags[0]} says ${value}` : `${tags.length} people say ${value}`;
  };
  return `${says(low)}, ${says(high)}. Hear them out.`;
}

function renderHand(s) {
  const vote = me(s).vote;
  const leads = onlyLeads(s, me(s));
  const deciding = canDecide(s);
  const chosen = deciding ? s.decision : vote;
  $("hand").hidden = leads && !deciding;
  $("hand-title").hidden = !deciding;
  $("hand-title").textContent = s.decision === null ? "Or decide yourself" : "Your decision";
  for (const button of $("hand").children) {
    button.setAttribute("aria-pressed", String(button.dataset.value === chosen));
    button.disabled = deciding ? button.dataset.value === "?" : s.revealed;
  }
  $("hand").classList.toggle("has-vote", chosen !== null);
  $("hand-hint").textContent = s.revealed
    ? guidance(s)
    : leads ? "You lead the fight. Name the task and reveal the cards when your team is ready."
    : vote === null ? "Play a card." : "Card played. Pick another to change it, or the same one to take it back.";
}

// ---------- Actions ----------

function act(message) {
  if (!connection?.send(message)) toast("Not connected. Try again in a moment.");
}

function toast(message) {
  $("toast").textContent = message;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").hidden = true), 4000);
}

function sendTask() {
  const task = $("task-input").value.trim();
  if (state && state.hostId === state.youId && task !== state.task) act({ type: "task", task });
}

async function copyLink() {
  const link = `${location.origin}/t/${state.code}`;
  try {
    await navigator.clipboard.writeText(link);
    $("copy-link").textContent = "Link copied";
    setTimeout(() => ($("copy-link").textContent = "Copy invite link"), 2000);
  } catch {
    toast(`Copy this link: ${link}`);
  }
}

function showSound(on) {
  setSound(on);
  $("sound").setAttribute("aria-pressed", String(on));
  $("sound").textContent = on ? "Sound on" : "Sound off";
}

function setMotion(on) {
  if (!on) stopFight();
  document.documentElement.classList.toggle("still", !on);
  $("motion").setAttribute("aria-pressed", String(on));
  $("motion").textContent = on ? "Animations on" : "Animations off";
}

$("join-form").addEventListener("submit", submitJoin);
$("code").addEventListener("input", () => {
  $("home-error").textContent = "";
  updateJoinLabel();
  refreshTaken();
});
window.addEventListener("resize", arrangeSeats);
window.addEventListener("focus", () => {
  if (!$("home").hidden && !connection) refreshTaken();
});
$("other-table").addEventListener("click", () => {
  history.pushState(null, "", "/");
  showHome();
});
$("copy-link").addEventListener("click", copyLink);
$("leave").addEventListener("click", () => {
  const { code } = state;
  if (connection.send({ type: "leave" })) return; // The server confirms by closing the socket.
  forget(code);
  history.replaceState(null, "", "/");
  showHome();
});
$("reveal").addEventListener("click", () => act({ type: "reveal" }));
$("next").addEventListener("click", () => act({ type: "next" }));
$("keeper-plays").addEventListener("click", () => act({ type: "keeper-plays", plays: !state.keeperPlays }));
$("again").addEventListener("click", () => act({ type: "again" }));
$("start-duel").addEventListener("click", () => act({ type: "duel" }));
$("pass").addEventListener("click", () => act({ type: "pass", from: currentSpeaker() }));
for (const button of document.querySelectorAll("[data-reaction]")) {
  button.addEventListener("click", () => act({ type: "react", reaction: button.dataset.reaction }));
}
$("open-trophies").addEventListener("click", () => $("trophies").showModal());
$("sound").addEventListener("click", () => {
  const on = $("sound").getAttribute("aria-pressed") !== "true";
  save("localStorage", "sound", on ? "on" : "off");
  showSound(on);
  play("mug");
});
$("task-form").addEventListener("submit", (event) => {
  event.preventDefault();
  $("task-input").blur();
});
$("task-input").addEventListener("blur", sendTask);
$("motion").addEventListener("click", () => {
  const on = still();
  save("localStorage", "motion", on ? "on" : "off");
  setMotion(on);
});
window.addEventListener("popstate", () => location.reload());

buildHand();
buildHeroes();
showSound(load("localStorage", "sound") === "on");
const motion = load("localStorage", "motion");
setMotion(motion ? motion === "on" : !matchMedia("(prefers-reduced-motion: reduce)").matches);

const code = codeFromPath();
const tag = code && load("sessionStorage", `tag:${code}`);
showHome();
const hero = code && load("sessionStorage", `hero:${code}`);
if (tag && hero) enter(code, tag, hero); // A refresh goes straight back to the seat.

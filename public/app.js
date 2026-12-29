import { CARDS, cardBack, cardFace } from "./cards.js";
import { Connection } from "./connection.js";
import { HEROES, heroById, heroImage } from "./heroes.js";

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

const me = (s) => s.players.find((p) => p.id === s.youId);

function render(next) {
  const previous = state;
  state = next;
  const isHost = next.hostId === next.youId;
  const voted = next.players.filter((p) => p.voted).length;

  document.title = next.task ? `${next.task} | Sprint Tavern` : "Sprint Tavern";
  $("room-code").textContent = next.code;
  $("round").textContent = next.round;
  $("task-form").hidden = !isHost;
  $("task-name").hidden = isHost;
  $("task-name").textContent = next.task || "Waiting for the keeper to name a task";
  if (document.activeElement !== $("task-input") || previous?.round !== next.round) {
    $("task-input").value = next.task;
  }

  $("host-actions").hidden = !isHost;
  $("reveal").hidden = next.revealed;
  $("reveal").disabled = voted === 0;
  $("next").hidden = !next.revealed;

  renderSeats(next, previous);
  renderVerdict(next, voted);
  renderHand(next);
}

function renderSeats(next, previous) {
  const list = $("seats");
  const known = new Map([...list.children].map((el) => [el.dataset.id, el]));
  const justRevealed = next.revealed && previous && !previous.revealed;
  let order = 0;

  for (const player of next.players) {
    let seat = known.get(player.id);
    known.delete(player.id);
    if (!seat) {
      seat = document.createElement("li");
      seat.className = "seat";
      seat.dataset.id = player.id;
      seat.innerHTML = '<div class="slot"></div><div class="plate"><span class="tag"></span><span class="role"></span></div>';
      seat.prepend(heroImage(player.hero));
      list.append(seat);
    }
    const isYou = player.id === next.youId;
    const portrait = seat.firstElementChild;
    if (!portrait.src.endsWith(`/${player.hero}.svg`)) portrait.src = `/heroes/${player.hero}.svg`;
    portrait.alt = heroById(player.hero)?.name ?? "";
    seat.classList.toggle("you", isYou);
    seat.classList.toggle("away", !player.connected);
    seat.querySelector(".tag").textContent = player.tag;
    const roles = [isYou && "You", player.id === next.hostId && "Keeper", !player.connected && "Away"];
    seat.querySelector(".role").textContent = roles.filter(Boolean).join(", ");

    const slot = seat.querySelector(".slot");
    let card = slot.firstElementChild;
    const before = previous?.players.find((p) => p.id === player.id);
    const swapped = isYou && before?.vote !== player.vote;
    if (card && (!player.voted || swapped || previous?.round !== next.round)) {
      card.remove();
      card = null;
    }
    if (player.voted && !card) {
      card = document.createElement("div");
      card.className = "played";
      card.append(cardBack());
      slot.append(card);
      if (previous) throwCard(card, isYou ? lastThrowOrigin : null);
    }
    if (card && next.revealed && !card.classList.contains("revealed")) {
      card.append(cardFace(player.vote, { small: true }));
      card.style.setProperty("--delay", justRevealed ? `${Math.min(order++ * 90, 900)}ms` : "0ms");
      card.getBoundingClientRect(); // Commit the face-down state so the flip animates.
      card.classList.add("revealed");
    }
    slot.setAttribute("role", "img");
    slot.setAttribute(
      "aria-label",
      next.revealed ? (player.voted ? `Played ${player.vote}` : "Did not play") : player.voted ? "Card played" : "Thinking",
    );
    seat.classList.toggle("low", isExtreme(next, player, "low"));
    seat.classList.toggle("high", isExtreme(next, player, "high"));
  }
  for (const gone of known.values()) gone.remove();
  arrangeSeats();

  if (justRevealed && next.players.some((p) => p.vote === "13")) {
    const stage = $("stage");
    stage.classList.remove("shake");
    stage.getBoundingClientRect();
    stage.classList.add("shake");
  }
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
    const waiting = s.players.filter((p) => !p.voted).map((p) => p.tag);
    main.textContent = `${voted} of ${s.players.length} played`;
    detail.textContent =
      s.players.length === 1 ? "You are alone in the tavern. Copy the invite link and share it with your team."
      : waiting.length === 0 ? "Every card is on the bar."
      : waiting.length <= 3 ? `Waiting for ${waiting.join(", ")}`
      : `Waiting for ${waiting.length} players`;
    return;
  }
  const { average, low, high, consensus } = s.summary;
  const names = (value) => s.players.filter((p) => p.vote === String(value)).map((p) => p.tag).join(", ");
  if (average === null) {
    main.textContent = "No estimate";
    detail.textContent = "Nobody played a number. Talk the task through and play again.";
  } else if (consensus) {
    main.textContent = `Everyone says ${low}`;
    detail.textContent = "The table agrees.";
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
      act({ type: "vote", card: me(state).vote === value ? null : value });
    });
    $("hand").append(button);
  }
}

function renderHand(s) {
  const vote = me(s).vote;
  for (const button of $("hand").children) {
    button.setAttribute("aria-pressed", String(button.dataset.value === vote));
    button.disabled = s.revealed;
  }
  $("hand").classList.toggle("has-vote", vote !== null);
  $("hand-hint").textContent = s.revealed
    ? s.hostId === s.youId ? "Start the next round when the table is ready." : "Waiting for the keeper to start the next round."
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

function setMotion(on) {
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
$("task-form").addEventListener("submit", (event) => {
  event.preventDefault();
  $("task-input").blur();
});
$("task-input").addEventListener("blur", sendTask);
$("motion").addEventListener("click", () => {
  const on = document.documentElement.classList.contains("still");
  save("localStorage", "motion", on ? "on" : "off");
  setMotion(on);
});
window.addEventListener("popstate", () => location.reload());

buildHand();
buildHeroes();
const motion = load("localStorage", "motion");
setMotion(motion ? motion === "on" : !matchMedia("(prefers-reduced-motion: reduce)").matches);

const code = codeFromPath();
const tag = code && load("sessionStorage", `tag:${code}`);
showHome();
const hero = code && load("sessionStorage", `hero:${code}`);
if (tag && hero) enter(code, tag, hero); // A refresh goes straight back to the seat.

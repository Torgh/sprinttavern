// Original card names and artwork. Keep the values in sync with CARDS in src/game.ts.
export const CARDS = [
  { value: "1", name: "Tallow Candle", color: "#a87327", art: '<path d="M32 6c7 8 8 13 4 17a6 6 0 0 1-8 0c-4-4-3-9 4-17z"/><path d="M24 30h16v20H24z"/><path d="M14 50h36v6H14z"/>' },
  { value: "2", name: "Full Tankard", color: "#b0541d", art: '<path d="M14 20a7 7 0 0 1 9-9 8 8 0 0 1 14 0 7 7 0 0 1 7 9v4H14z"/><path fill-rule="evenodd" d="M16 27h26v3h5a7 7 0 0 1 7 7v7a7 7 0 0 1-7 7h-5v5H16zm26 8v11h4a3 3 0 0 0 3-3v-5a3 3 0 0 0-3-3z"/>' },
  { value: "3", name: "Cellar Key", color: "#5c7a33", art: '<path fill-rule="evenodd" d="M32 5a13 13 0 0 1 4 25v28h-8v-4h-9v-6h9v-5h-6v-6h6v-7a13 13 0 0 1 4-25zm0 7a6 6 0 1 0 0 12 6 6 0 0 0 0-12z"/>' },
  { value: "5", name: "Oak Shield", color: "#7b4d2a", art: '<path fill-rule="evenodd" d="M32 5l22 7v18c0 14-9 23-22 29C19 53 10 44 10 30V12zm0 7l-15 5v13c0 10 6 17 15 22 9-5 15-12 15-22V17z"/><path d="M32 20l8 11-8 13-8-13z"/>' },
  { value: "8", name: "War Anvil", color: "#526675", art: '<path d="M20 14h36v8c-9 1-14 5-15 11h-1v7h6l5 7v7H15v-7l5-7h6v-7h-2C15 32 9 27 7 18h13z"/>' },
  { value: "13", name: "Dragon Eye", color: "#a32c1f", art: '<path fill-rule="evenodd" d="M3 34C11 20 21 14 32 14s21 6 29 20C53 47 43 53 32 53S11 47 3 34zm29-13a13 13 0 1 0 0 26 13 13 0 0 0 0-26z"/><path d="M32 22c5 8 5 16 0 24-5-8-5-16 0-24z"/><path d="M10 17L6 6l13 6zM54 17l4-11-13 6z"/>' },
  { value: "?", name: "Clouded Orb", color: "#66548a", art: '<path fill-rule="evenodd" d="M32 5a21 21 0 1 1 0 42 21 21 0 0 1 0-42zM20 24c4-6 9-6 13-3s8 2 11-2c0 8-6 11-12 8-5-3-9-2-12-3z"/><path d="M17 48h30l6 10H11z"/>' },
];

const byValue = new Map(CARDS.map((card) => [card.value, card]));

const INK = "#24140f";
const FRAME = `<rect x="2" y="5" width="100" height="140" rx="10" opacity=".35"/><rect width="100" height="140" rx="10" fill="#8a5a2e" stroke="${INK}" stroke-width="3"/>`;

function svg(content) {
  const holder = document.createElement("span");
  // Only the constants in this file are ever used as markup.
  holder.innerHTML = `<svg viewBox="-9 -12 118 160" aria-hidden="true">${content}</svg>`;
  return holder.firstChild;
}

/** `small` swaps the name for a bigger number, so table cards stay readable. */
export function cardFace(value, { small = false } = {}) {
  const { name, color, art } = byValue.get(value);
  const face = svg(`${FRAME}<path d="M50 2H90Q98 2 98 10V130Q98 138 90 138H50Z" fill="#6c4320"/>
    <path d="M10 ${small ? 130 : 104}V48C10 22 30 12 50 12S90 22 90 48V${small ? 130 : 104}Z" fill="${color}" stroke="${INK}" stroke-width="3"/>
    <g transform="translate(20 ${small ? 53 : 33})" opacity=".45">${art}</g><g transform="translate(18 ${small ? 50 : 30})" fill="#fff3d3">${art}</g>
    ${small ? "" : `<path d="M-3 104H103L97 116 103 128H-3L3 116Z" fill="#f1dfb4" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><text x="50" y="120.5" text-anchor="middle" font-size="13" font-weight="800" fill="#2a1a10">${name}</text>`}
    <g transform="${small ? "translate(3 5) scale(1.75) translate(-3 -2)" : ""}"><path d="M12-8 30 2V20L12 30-6 20V2Z" fill="#2f78bd" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M12-5 27 3 12 11-3 3Z" fill="#7fc0ee"/><text x="12" y="19" text-anchor="middle" font-size="19" font-weight="800" fill="#fff" stroke="${INK}" stroke-width="4" paint-order="stroke">${value}</text></g>`);
  face.classList.add("face");
  return face;
}

export function cardBack() {
  const back = svg(`${FRAME}<rect x="8" y="8" width="84" height="124" rx="6" fill="#7c2a24" stroke="${INK}" stroke-width="3"/><path d="M50 10H88V130H50Z" fill="#5f1d1a"/><path d="M50 22 80 70 50 118 20 70Z" fill="none" stroke="#dba93c" stroke-width="3"/><g transform="translate(29 48) scale(.68)" fill="#dba93c">${byValue.get("2").art}</g>`);
  back.classList.add("back");
  return back;
}

// What waits in the lair. Artwork is original and lives in /monsters/<id>.svg.
// Keep the cards and ids in sync with MONSTERS in src/game.ts.
export const MONSTERS = [
  { card: "1", id: "rat", name: "Nibbs", title: "The Crumb Thief" },
  { card: "2", id: "slime", name: "Old Spillage", title: "The Living Ale" },
  { card: "3", id: "mimic", name: "Latch", title: "The Hungry Chest" },
  { card: "5", id: "ogre", name: "Gorbo", title: "The Doorbreaker" },
  { card: "8", id: "kraken", name: "Madam Undertow", title: "The Cellar Kraken" },
  { card: "13", id: "wyrm", name: "Skorvath", title: "The Deadline" },
];

const byId = new Map(MONSTERS.map((monster) => [monster.id, monster]));
export const monsterById = (id) => byId.get(id);
export const monsterSrc = (id) => `/monsters/${id ?? "shadow"}.svg`;

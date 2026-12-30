// The regulars. Artwork is original and lives in /heroes/<id>.svg.
// Keep the ids in sync with HEROES in src/game.ts.
export const HEROES = [
  { id: "badger", name: "Bramble", title: "The Brewkeeper", color: "#c98b3c", line: `Fills every sprint to the brim, never over it.`, cry: "Barrels up!" },
  { id: "goblin", name: "Fizzwick", title: "The Tinkerer", color: "#6d5aa8", line: `Says "it is only a two". It never is.`, cry: "Hold my wrench!" },
  { id: "bard", name: "Old Marrow", title: "The Bard", color: "#3f7f86", line: `Has seen this ticket before. Several lives ago.`, cry: "One more verse!" },
  { id: "knight", name: "Dame Thornhelm", title: "The Bulwark", color: "#7a8f3c", line: `Defends the scope against all comers.`, cry: "Shields together!" },
  { id: "witch", name: "Mirelle", title: "The Hedge Witch", color: "#c06b3e", line: `Reads story points in the tea leaves.`, cry: "It is in the leaves!" },
  { id: "dwarf", name: "Grunda", title: "The Stonebraider", color: "#5a86a8", line: `Digs until the root cause is found.`, cry: "Dig in!" },
  { id: "dragon", name: "Cinder", title: "The Hoarder", color: "#4c5a7d", line: `Guards a hoard of unfinished side quests.`, cry: "Mine, all mine!" },
  { id: "owl", name: "Professor Quill", title: "The Sage", color: "#8c4a4a", line: `Will need a bit more context, please.`, cry: "Citation needed!" },
  { id: "fox", name: "Vesper", title: "The Rogue", color: "#5c8f87", line: `Finds the shortcut. Bills for the long way.`, cry: "Never saw me!" },
  { id: "orc", name: "Brugga", title: "The Enforcer", color: "#a8743a", line: `Politely asks blockers to move. Once.`, cry: "Move, please!" },
  { id: "frog", name: "Mr. Croaksworth", title: "The Alchemist", color: "#8a5a86", line: `Turns vague wishes into golden criteria.`, cry: "To the cauldron!" },
  { id: "cat", name: "Captain Saffron", title: "The Corsair", color: "#3f7d9c", line: `Sails around scope creep with one eye shut.`, cry: "Hoist the sails!" },
  { id: "golem", name: "Cobble", title: "The Golem", color: "#a2593f", line: `Slow to start. Impossible to stop.`, cry: "Rock solid!" },
  { id: "ghost", name: "Lady Vellum", title: "The Haunting", color: "#4d4a78", line: `Was never told the meeting moved.`, cry: "Boo to that!" },
  { id: "elf", name: "Sorrel", title: "The Pathfinder", color: "#b98d35", line: `Tracks bugs across three repositories.`, cry: "On the trail!" },
  { id: "clock", name: "Tick", title: "The Clockwork", color: "#527a55", line: `Precise to the minute, wrong by a week.`, cry: "Tick tock!" },
];

const byId = new Map(HEROES.map((hero) => [hero.id, hero]));
export const heroById = (id) => byId.get(id);

export function heroImage(id) {
  const image = document.createElement("img");
  image.src = `/heroes/${id}.svg`;
  image.alt = "";
  image.draggable = false;
  return image;
}

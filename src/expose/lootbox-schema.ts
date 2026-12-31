import { integer, list, object, text } from './schema';

export const lootboxSelection = object({
  kind: { type: 'string', enum: ['treasure', 'pill', 'resource', 'soul_artifact'] },
  rarity: { type: 'string', enum: ['rare', 'epic', 'mythic', 'pill', 'resource', 'soul_artifact'] },
  choices: list(object({ treasureId: integer, name: text, rarity: text, quantity: integer }, ['quantity']))
});

export const lootboxOpenResult = object(
  {
    lootboxId: integer,
    lootboxName: text,
    openCount: integer,
    skippedTitles: list(text),
    rewards: list(object({ category: text, rewardId: integer, name: text, quantity: integer })),
    selection: lootboxSelection
  },
  ['lootboxId', 'selection', 'skippedTitles']
);

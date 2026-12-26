import { boolean, fields, integer, list, object, text } from './schema';
import { optionalFields } from './gameplay-contract';

const pagination = fields(integer, 'page pages total');
const availability = object(fields(boolean, 'pending entered listed'));
const stats = fields(integer, 'life physicalAttack magicAttack physicalDefense magicDefense speed');

export const pet = object(
  {
    ...fields(
      integer,
      'id power remainingSeconds bloodline rank cultivationGainPercent inbornBloodlinePercent bloodlineRefinement bloodlineRefinementCap affection cultivation goal'
    ),
    ...fields(text, 'displayName state realmName coTalent relation battleBlockReason growth'),
    ...fields(
      boolean,
      'canPlay canName canRevive canExtendLife canSelect selectedForBattle needsOwnerRealm canMove canTrain canBreakthrough deathClearedSelection'
    )
  },
  'power coTalent realmName cultivationGainPercent bloodlineRefinement bloodlineRefinementCap canRevive canSelect selectedForBattle needsOwnerRealm battleBlockReason growth deathClearedSelection'.split(
    ' '
  )
);
export const petPage = object(
  {
    ...pagination,
    pets: list(pet),
    selectedPetId: integer,
    selectedActive: boolean,
    occupied: integer,
    capacity: integer,
    hasVacancy: boolean,
    availability,
    focusMissing: boolean
  },
  ['pets', 'selectedPetId', 'selectedActive', 'occupied', 'capacity', 'hasVacancy', 'availability', 'focusMissing']
);
export const profession = object(
  {
    ...fields(integer, 'rank experience nextRankExperience maxExperience dailyExperience capacity'),
    earnedToday: boolean,
    pastureOpen: boolean,
    nextExpansion: object({ ...fields(integer, 'capacity requiredExperience missingExperience spiritStones'), unlocked: boolean })
  },
  ['nextRankExperience', 'nextExpansion']
);
export const pasture = object(
  {
    ...fields(integer, 'level capacity occupied experience petCareCapacity selectedPetId nextExpansionExperience'),
    selectedBlockReason: text,
    selectedActive: boolean,
    selectionBlockReason: text,
    availability,
    pets: list(pet),
    profession
  },
  ['petCareCapacity', 'selectedPetId', 'selectedBlockReason', 'selectionBlockReason', 'availability', 'pets', 'nextExpansionExperience']
);
export const bestiary = object(
  {
    activeCount: integer,
    lifeBonusBps: integer,
    species: list(text),
    entries: list(
      object({ species: text, name: text, dungeonId: integer, dungeonName: text, discovered: boolean, enabled: boolean }, ['dungeonId', 'dungeonName'])
    )
  },
  ['species', 'entries']
);
export const replacementPet = object({ id: integer, name: text, remainingSeconds: integer, expiresAt: text, selected: boolean }, ['selected']);
export const replacementOptions = object(
  {
    ...pagination,
    profession,
    incoming: replacementPet,
    occupied: integer,
    capacity: integer,
    hasVacancy: boolean,
    pets: list(replacementPet)
  },
  ['pets']
);
export const replacement = object(
  {
    incoming: replacementPet,
    outgoing: replacementPet,
    confirmationRef: text,
    movedOut: boolean,
    outgoingExpired: boolean,
    clearedSelection: boolean
  },
  ['confirmationRef', 'movedOut', 'outgoingExpired', 'clearedSelection']
);
const feed = object({ itemId: integer, quantity: integer });

export const plan = object({ petId: integer, feeds: list(feed) }, ['petId', 'feeds']);
const cost = object({ materials: list(feed), spiritStones: integer }, ['materials']);

const material = object({
  ...fields(integer, 'bloodline refinement affection cultivation goal expiresAt'),
  ...fields(text, 'realmName coTalent'),
  talent: object({ ...fields(text, 'primary secondary'), ...fields(integer, 'generalPercent primaryPercent secondaryPercent') })
});

export const trainingOptions = object(
  {
    ...pagination,
    name: text,
    before: integer,
    goal: integer,
    items: list(
      object({ id: integer, name: text, gain: integer, available: integer, previewQuantity: integer, material }, ['available', 'previewQuantity', 'material'])
    )
  },
  ['items']
);
const trainingExtras = {
  ...fields(integer, 'realmBefore realmAfter lifeDaysAdded devoursAfter beyondGoal goal capacityBefore capacityAfter'),
  ...fields(text, 'devourDay petName materialPetName currentRealmName nextRealmName ownerRealmName confirmationRef'),
  canFightAfter: boolean,
  material
};

export const training = object(
  {
    input: object(
      {
        kind: text,
        petId: integer,
        itemId: integer,
        quantity: integer,
        materialPetId: integer,
        feeds: list(feed),
        clearMaterialSelection: boolean
      },
      ['petId', 'itemId', 'quantity', 'materialPetId', 'feeds', 'clearMaterialSelection']
    ),
    before: integer,
    after: integer,
    cost,
    ...trainingExtras
  },
  Object.keys(trainingExtras)
);
const growthExtras = {
  ...fields(integer, 'refinementRealm refinement nextRefinement successPercent attempt guaranteedAttempt'),
  life: object({ beforeExpiresAt: text, afterExpiresAt: text, beforeSeconds: integer, afterSeconds: integer, addedDays: integer }),
  statGain: object(stats),
  confirmationRef: text
};

export const growth = object(
  {
    petId: integer,
    kind: text,
    bloodline: integer,
    rank: integer,
    nextGrade: integer,
    cost,
    displayName: text,
    effect: text,
    ...growthExtras
  },
  Object.keys(growthExtras)
);
const event = object(
  {
    ...fields(integer, 'id batchId petId bloodline remainingSeconds'),
    ...fields(text, 'state species speciesName realmName dungeonName coTalent expiresAt')
  },
  ['batchId', 'petId', 'bloodline', 'remainingSeconds', 'species', 'speciesName', 'realmName', 'dungeonName', 'coTalent', 'expiresAt']
);

export const eventPage = object({ ...pagination, batchId: integer, events: list(event), claimRef: text }, ['batchId', 'events', 'claimRef']);
export const encounters = list(event);
const entry = { slot: text, slotName: text, kind: text, assetId: integer, name: text, requiredRealm: text, active: boolean };

export const loadout = object({ petId: integer, petName: text, petRealm: text, canFight: boolean, entries: list(object(entry, ['slotName'])) }, [
  'petId',
  'petName',
  'petRealm',
  'entries'
]);
export const candidates = object({ ...pagination, items: list(object({ ...entry, fromPlayer: boolean, selectable: boolean }, ['slotName'])) }, ['items']);
export const loadoutQuote = object(
  {
    entry: object(entry, ['slotName']),
    replacesId: integer,
    replacesName: text,
    fromPlayer: boolean,
    confirmationRef: text
  },
  ['replacesId', 'replacesName', 'confirmationRef']
);
export const battlePanel = object(
  {
    ...stats,
    ...fields(text, 'petName petSpecies petRealm coTalent blockReason selectionBlockReason battleSkill passiveSkill divineSkill'),
    petId: integer,
    petBloodline: integer,
    remainingSeconds: integer,
    needsOwnerRealm: boolean,
    availability
  },
  'petName petSpecies petRealm coTalent blockReason selectionBlockReason battleSkill passiveSkill divineSkill petId petBloodline remainingSeconds needsOwnerRealm availability'.split(
    ' '
  )
);
const subject = object({ id: integer, name: text }, ['name']);

export const selection = object({ previous: subject, current: subject, canRestore: boolean, inactiveLoadout: list(object(entry, ['slotName'])) }, [
  'previous',
  'current',
  'inactiveLoadout'
]);
export const listing = object({
  petId: integer,
  itemName: text,
  price: integer,
  fee: integer,
  net: integer,
  fromPasture: boolean,
  listingSeconds: integer,
  listingEndsAt: text,
  confirmBy: text,
  confirmationRef: text,
  pet: optionalFields({
    ...fields(text, 'species coTalent realmName expiresAt'),
    ...fields(integer, 'realmLevel cultivation bloodline bloodlineRefinement godRank'),
    ancestral: boolean
  })
});

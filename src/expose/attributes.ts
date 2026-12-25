import { boolean, integer, list, number, object, text } from './schema';

const numericFields = [
  'strength',
  'maxStrength',
  'intelligence',
  'maxIntelligence',
  'constitution',
  'maxConstitution',
  'agility',
  'maxAgility',
  'luck',
  'maxLuck',
  'combatPower',
  'physicalAttack',
  'physicalDefense',
  'magicAttack',
  'magicDefense',
  'spiritualPower',
  'mentalPower',
  'hp',
  'speed',
  'critRate',
  'critDamage',
  'antiCritRate',
  'hitRate',
  'dodgeRate'
] as const;

const recoverySource = object({
  source: { type: 'string', enum: ['equipment_set', 'skill_book', 'soul_artifact'] },
  templateId: integer,
  name: text,
  mp: number,
  mental: number,
  pieces: integer,
  currentPieces: integer,
  active: boolean,
  status: text,
  statusText: text,
  conditionText: text
});

const recoverySummary = object(
  {
    configured: boolean,
    enabled: boolean,
    cap: number,
    mpTotal: number,
    mentalTotal: number,
    mp: number,
    mental: number,
    mpPerRound: number,
    mentalPerRound: number,
    mentalAvailable: boolean,
    sources: list(recoverySource),
    note: text
  },
  ['mpPerRound', 'mentalPerRound', 'mentalAvailable']
);

const optionalStats = {
  critDamageImmunity: number,
  mpRecoveryEfficiency: number,
  mentalRecoveryEfficiency: number,
  spiritPetLifeBonusBps: integer,
  criticalRates: object({ critRate: number, critDamage: number, antiCritRate: number }),
  resourceRecovery: recoverySummary
};

export const attributesSchema = object(
  {
    uid: { type: 'integer', minimum: 1 },
    daoName: text,
    realmName: text,
    maxAttributeBonus: integer,
    access: object({ canUseMeridian: boolean, canUseSoulArtifact: boolean, canUseSoulPath: boolean, canUseSpiritPet: boolean }, ['canUseSpiritPet']),
    ...Object.fromEntries(numericFields.map(key => [key, integer])),
    ...optionalStats
  },
  Object.keys(optionalStats)
);

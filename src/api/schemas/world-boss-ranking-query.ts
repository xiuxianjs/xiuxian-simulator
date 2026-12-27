export interface WorldBossRankingQuery {
  stageLevel: number;
  challengeAttempts?: number;
  stageName: string;
  available: boolean;
  unavailableMessage: string;
  ranking: { rank: number; name: string; damage: number | bigint }[];
  myRank: number | null;
  myDamage: number | bigint;
}

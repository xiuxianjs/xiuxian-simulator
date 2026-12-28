export type WorldMilestoneDisplay = {
  milestoneCount: number;
  status: 'claimed' | 'claimable' | 'locked';
  rewardText: string;
};

export type WorldMilestoneViewResult =
  | { code: 'EMPTY' }
  | {
      code: 'VIEW';
      worldCountText: string;
      nextMilestoneCount: number | null;
      nextMilestoneGapText: string;
      unclaimedCount: number;
      milestones: WorldMilestoneDisplay[];
    };

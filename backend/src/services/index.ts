import type { Db } from '../db/index.js';
import { createAuthService } from './auth.js';
import { createChallengeEngine } from './challenges.js';
import { createScoringService } from './scoring.js';
import { createCompetitionService } from './competitions.js';
import { createRewardService } from './rewards.js';
import { createEngagementService } from './engagement.js';

export function createServices(db: Db) {
  const auth = createAuthService(db);
  const challenges = createChallengeEngine(db);
  const scoring = createScoringService(db);
  const competitions = createCompetitionService(db);
  const rewards = createRewardService(db);
  const engagement = createEngagementService(db, scoring.awardPoints);
  return { db, auth, challenges, scoring, competitions, rewards, engagement };
}

export type Services = ReturnType<typeof createServices>;

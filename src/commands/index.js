import { moderationCommands } from './moderation.js';
import { registrationCommands } from './registration.js';
import { utilityCommands } from './utility.js';
import { communityCommands } from './community.js';
import { backfillCommand } from './backfill.js';

export const commands = [
  ...utilityCommands,
  ...moderationCommands,
  ...registrationCommands,
  ...communityCommands,
  backfillCommand,
];

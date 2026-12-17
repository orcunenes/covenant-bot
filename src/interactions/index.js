import { help } from './help.js';
import { roles } from './roles.js';
import { register } from './register.js';
import { poll } from './poll.js';
import { ticket } from './ticket.js';
import { marry } from './marry.js';
import { backfill } from './backfill.js';

export const interactions = new Map(
  [help, roles, register, poll, ticket, marry, backfill].map((handler) => [
    handler.namespace,
    handler,
  ]),
);

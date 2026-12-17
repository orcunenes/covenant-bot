import test from 'node:test';
import assert from 'node:assert/strict';
import { Collection, PermissionFlagsBits as P, PermissionsBitField, ChannelType } from 'discord.js';
import { Store } from '../src/core/database.js';
import { KeyedMutex } from '../src/core/mutex.js';
import { newPoll, castVote, pollCard, pollKey } from '../src/services/polls.js';
import { interactions } from '../src/interactions/index.js';
import { openTicket, closeTicket } from '../src/services/tickets.js';
import { createGuard, hasInvite } from '../src/services/guard.js';
import { Cooldowns } from '../src/core/limits.js';
import { loadConfig } from '../src/config.js';

test('poll voting replaces a previous vote and prevents duplicate counts', () => {
  const poll = newPoll('g', 'creator', 'Which?', ['A', 'B']);
  const first = castVote(poll, 'u', 0);
  const changed = castVote(first, 'u', 1);
  assert.equal(Object.keys(changed.votes).length, 1);
  assert.equal(changed.votes.u, 1);
  assert.equal(first.votes.u, 0);
  assert.throws(() => castVote({ ...poll, closed: true }, 'u', 1), /kapatılmış/);
  for (const option of [-1, 2, 0.5, NaN]) assert.throws(() => castVote(poll, 'u', option));
  assert.throws(() => newPoll('g', 'u', 'Q', ['A', 'a']), /farklı/);
  pollCard(changed).components[0].toJSON();
});

test('poll handler rejects a copied message and unauthorized closure', async (t) => {
  const store = new Store(':memory:');
  t.after(() => store.close());
  const poll = {
    ...newPoll('g', 'creator', 'Q', ['A', 'B']),
    messageId: 'message',
    channelId: 'channel',
  };
  store.set(pollKey('g', poll.id), poll);
  const ctx = {
    guild: { id: 'g' },
    user: { id: 'outsider' },
    member: {},
    channel: { id: 'channel', permissionsFor: () => new PermissionsBitField() },
    app: { store, mutex: new KeyedMutex() },
    defer: async () => {},
    source: { isButton: () => true, message: { id: 'copied' } },
  };
  await assert.rejects(interactions.get('poll').execute(ctx, ['vote', poll.id, '0']), /bulunamadı/);
  ctx.source.message.id = 'message';
  await assert.rejects(interactions.get('poll').execute(ctx, ['close', poll.id]), /yalnızca/);
  assert.equal(store.get(pollKey('g', poll.id)).closed, false);
});

test('registration buttons reject another staff member and expired requests', async (t) => {
  const store = new Store(':memory:');
  t.after(() => store.close());
  const key = 'registration:g:r';
  store.set(key, { targetId: 'target', staffId: 'staff', expires: Date.now() + 10000 });
  const ctx = {
    guild: { id: 'g' },
    user: { id: 'intruder' },
    app: { store, mutex: new KeyedMutex() },
    source: { isButton: () => true },
    defer: async () => {},
  };
  await assert.rejects(
    interactions.get('register').execute(ctx, ['r', 'male']),
    /başka bir yetkili/,
  );
  store.set(key, { staffId: 'intruder', expires: 0 });
  await assert.rejects(interactions.get('register').execute(ctx, ['r', 'male']), /süresi/);
});

test('concurrent ticket creation makes one private room; closure preserves the archive', async (t) => {
  const store = new Store(':memory:');
  t.after(() => store.close());
  let creations = 0;
  let createOptions;
  let overwrite;
  const channel = {
    id: 'ticket-channel',
    send: async () => ({ id: 'ticket-message' }),
    permissionOverwrites: {
      edit: async (id, options) => {
        overwrite = { id, options };
      },
    },
  };
  const ctx = {
    guild: {
      id: 'g',
      roles: { fetch: async () => ({ id: 'support' }) },
      channels: {
        fetch: async (id) => (id === 'category' ? { type: ChannelType.GuildCategory } : channel),
        create: async (options) => {
          creations++;
          createOptions = options;
          return channel;
        },
      },
    },
    user: { id: '12345678901234567' },
    member: { permissions: new PermissionsBitField(), roles: { cache: new Collection() } },
    app: {
      store,
      mutex: new KeyedMutex(),
      client: { user: { id: 'bot' } },
      config: { tickets: { categoryId: 'category', supportRoleId: 'support' }, logs: {} },
    },
    reply: async () => {},
  };
  await Promise.all([
    openTicket(ctx, 'Help', 'I need some help.'),
    openTicket(ctx, 'Help', 'I need some help.'),
  ]);
  assert.equal(creations, 1);
  assert.deepEqual(createOptions.permissionOverwrites.find((item) => item.id === 'g').deny, [
    P.ViewChannel,
  ]);
  assert.ok(
    createOptions.permissionOverwrites
      .find((item) => item.id === ctx.user.id)
      .allow.includes(P.ReadMessageHistory),
  );
  ctx.channel = channel;
  ctx.source = { message: { id: 'ticket-message', edit: async () => {} } };
  await closeTicket(ctx, channel.id);
  assert.equal(store.get('ticket:g:ticket-channel').closed, true);
  assert.equal(store.get(`ticket-active:g:${ctx.user.id}`), null);
  assert.equal(overwrite.options.SendMessages, false);
  assert.equal(overwrite.options.ViewChannel, undefined);
});

test('ticket closure rejects another ordinary member', async (t) => {
  const store = new Store(':memory:');
  t.after(() => store.close());
  store.set('ticket:g:c', { ownerId: 'owner', closed: false, messageId: 'm' });
  const ctx = {
    guild: { id: 'g' },
    channel: { id: 'c' },
    user: { id: 'other' },
    member: { permissions: new PermissionsBitField(), roles: { cache: new Collection() } },
    source: { message: { id: 'm' } },
    app: { store, mutex: new KeyedMutex(), config: { tickets: { supportRoleId: 'support' } } },
  };
  await assert.rejects(closeTicket(ctx, 'c'), /yalnızca/);
});

test('invite filter recognizes Discord URLs without matching unrelated domains', () => {
  for (const text of [
    'discord.gg/test',
    'join https://discord.com/invite/test',
    '<https://discordapp.com/invite/test>',
  ])
    assert.equal(hasInvite(text), true);
  for (const text of [
    'https://notdiscord.gg/test',
    'https://discord.gg.evil.test/hello',
    'ordinary message',
  ])
    assert.equal(hasInvite(text), false);
});

test('invite log throttling does not disable subsequent spam enforcement', async (t) => {
  const store = new Store(':memory:');
  t.after(() => store.close());
  let timeouts = 0;
  const config = loadConfig({}, { credentials: false });
  config.guildId = 'g';
  config.guard.enabled = true;
  config.guard.spamThreshold = 3;
  const app = { config, store, cooldowns: new Cooldowns() };
  const guard = createGuard(app);
  const guild = { id: 'g', ownerId: 'owner' };
  const message = {
    guildId: 'g',
    guild,
    channelId: 'c',
    author: { id: 'u' },
    content: 'discord.gg/test',
    deletable: true,
    delete: async () => {},
    member: {
      id: 'u',
      guild,
      user: { bot: false },
      permissions: new PermissionsBitField(),
      roles: { cache: new Collection() },
      moderatable: true,
      timeout: async () => {
        timeouts++;
      },
    },
  };
  await guard.message(message);
  message.content = 'spam';
  await guard.message(message);
  await guard.message(message);
  await guard.message(message);
  assert.equal(timeouts, 1);
});

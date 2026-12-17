import test from 'node:test';
import assert from 'node:assert/strict';
import { Collection, PermissionsBitField, PermissionFlagsBits as P } from 'discord.js';
import { routeMessage, routeInteraction } from '../src/core/router.js';
import { registry, userOption, reasonOption } from '../src/core/commands.js';
import { commands } from '../src/commands/index.js';
import { Cooldowns } from '../src/core/limits.js';
import { KeyedMutex } from '../src/core/mutex.js';
import { Store } from '../src/core/database.js';
import { interactions } from '../src/interactions/index.js';

test('prefix and slash routes resolve identical target and reason values', async () => {
  const received = [];
  const targetId = '12345678901234567';
  const target = { id: targetId };
  const actor = {
    id: '22345678901234567',
    permissions: new PermissionsBitField(),
    roles: { cache: new Collection() },
  };
  const guild = {
    id: 'g',
    members: {
      fetch: async ({ user }) => (user === targetId ? target : actor),
      fetchMe: async () => actor,
    },
  };
  const channel = { permissionsFor: () => actor.permissions };
  const probe = {
    name: 'probe',
    options: [userOption(), reasonOption],
    execute: async (ctx) => {
      const member = await ctx.target();
      received.push({ id: member.id, reason: ctx.reason() });
    },
  };
  const app = {
    config: { guildId: 'g', prefix: '.', enablePrefix: true, roles: {} },
    lookup: registry([probe]),
    cooldowns: new Cooldowns(),
  };
  await routeMessage(app, {
    content: `.probe <@${targetId}> two words`,
    author: actor,
    guildId: 'g',
    guild,
    member: actor,
    channel,
  });
  app.cooldowns = new Cooldowns();
  const source = {
    guildId: 'g',
    guild,
    channel,
    member: actor,
    user: actor,
    inGuild: () => true,
    isRepliable: () => true,
    isChatInputCommand: () => true,
    commandName: 'probe',
    options: { get: (name) => ({ value: name === 'uye' ? targetId : 'two words' }) },
    deferReply: async () => {
      source.deferred = true;
    },
  };
  await routeInteraction(app, source);
  assert.deepEqual(received, [
    { id: targetId, reason: 'two words' },
    { id: targetId, reason: 'two words' },
  ]);
});

test('unlock restores allow, deny and inherit exactly, including after a failed lock API call', async (t) => {
  const store = new Store(':memory:');
  t.after(() => store.close());
  const lock = commands.find((command) => command.name === 'lock');
  const unlock = commands.find((command) => command.name === 'unlock');
  for (const previous of [true, false, null]) {
    const edits = [];
    const overwrite = {
      allow: new PermissionsBitField(previous === true ? [P.SendMessages] : []),
      deny: new PermissionsBitField(previous === false ? [P.SendMessages] : []),
    };
    const channel = {
      id: 'c',
      isThread: () => false,
      permissionOverwrites: {
        cache: new Collection([['g', overwrite]]),
        edit: async (_, patch) => edits.push(patch.SendMessages),
      },
    };
    const ctx = {
      channel,
      guild: { id: 'g', channels: { fetch: async () => channel } },
      user: { id: 'u' },
      app: { store, mutex: new KeyedMutex(), config: { logs: {} } },
      auditReason: () => 'test',
      reason: () => 'test',
      reply: async () => {},
    };
    await lock.execute(ctx);
    assert.equal(store.get('lock:g:c').sendMessages, previous);
    await unlock.execute(ctx);
    assert.deepEqual(edits, [false, previous]);
    assert.equal(store.get('lock:g:c'), null);
    channel.permissionOverwrites.edit = async () => {
      throw new Error('network error');
    };
    await assert.rejects(lock.execute(ctx), /network error/);
    assert.equal(store.get('lock:g:c').sendMessages, previous);
    store.delete('lock:g:c');
  }
});

test('bulk role buttons cannot be claimed by another administrator', async (t) => {
  const store = new Store(':memory:');
  t.after(() => store.close());
  store.set('backfill:g:job', {
    ownerId: 'owner',
    ids: ['target'],
    roleId: 'role',
    expires: Date.now() + 10000,
  });
  const ctx = {
    guild: { id: 'g' },
    user: { id: 'other-admin' },
    member: { permissions: new PermissionsBitField(P.Administrator) },
    source: { isButton: () => true },
    defer: async () => {},
    app: { store, mutex: new KeyedMutex() },
  };
  await assert.rejects(
    interactions.get('backfill').execute(ctx, ['job', 'apply']),
    /başka bir yetkili/,
  );
  assert.equal(store.get('backfill:g:job').done, undefined);
});

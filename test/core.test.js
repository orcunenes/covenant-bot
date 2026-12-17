import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { commands } from '../src/commands/index.js';
import { parseArguments, registry, slashData } from '../src/core/commands.js';
import { Store } from '../src/core/database.js';
import { KeyedMutex } from '../src/core/mutex.js';
import { Cooldowns, SlidingWindow } from '../src/core/limits.js';
import { parseDuration } from '../src/commands/moderation.js';
import { card } from '../src/ui/card.js';
import { helpCard } from '../src/commands/utility.js';
import { loadConfig, validateSettings } from '../src/config.js';
import { createApp } from '../src/app.js';

const lookup = registry(commands);

test('all slash definitions serialize, with unique names and legacy aliases', () => {
  const names = commands.map((command) => slashData(command).toJSON().name);
  assert.equal(names.length, new Set(names).size);
  for (const alias of [
    'k',
    'kayıt',
    'kayit',
    'sil',
    'temizle',
    'ima',
    'evlen',
    'ban',
    'mute',
    'unmute',
    'lock',
    'unlock',
    'userinfo',
    'help',
    'slowmode',
  ])
    assert.ok(lookup.has(alias), alias);
  assert.throws(() => registry([commands[0], commands[0]]), /Duplicate/);
});

test('prefix parser retains quoted poll questions and multiword reasons', () => {
  assert.deepEqual(parseArguments(lookup.get('anket'), '"Hangi oyun?" Valorant | Minecraft'), {
    soru: 'Hangi oyun?',
    secenekler: 'Valorant | Minecraft',
  });
  assert.deepEqual(
    parseArguments(lookup.get('mute'), '<@12345678901234567> 10m Tekrarlayan spam'),
    { uye: '12345678901234567', sure: '10m', sebep: 'Tekrarlayan spam' },
  );
});

test('prefix validation rejects missing, out-of-range, noninteger and extra input', () => {
  for (const value of ['0', '101', '2.5', '-1', '20junk', '20 more'])
    assert.throws(() => parseArguments(lookup.get('sil'), value));
  assert.throws(() => parseArguments(lookup.get('ban'), ''));
  assert.throws(() => parseArguments(lookup.get('panel'), 'anything'));
  assert.deepEqual(parseArguments(lookup.get('slowmode'), '0'), { saniye: 0 });
});

test('timeout durations enforce Discord’s 28-day boundary', () => {
  assert.equal(parseDuration('28d'), 2419200000);
  assert.equal(parseDuration('10m'), 600000);
  assert.equal(parseDuration('2H'), 7200000);
  for (const input of ['29d', '0s', '10', '-1h', '1.5m', '999999999999999999d'])
    assert.throws(() => parseDuration(input));
});

test('SQLite preserves records and poll votes after restart, scoped to guild', () => {
  const directory = mkdtempSync(join(tmpdir(), 'covenant-test-'));
  const file = join(directory, 'test.sqlite');
  let store;
  try {
    store = new Store(file);
    const id = store.addCase({
      guildId: 'g1',
      actorId: 'a',
      targetId: 'u',
      action: 'warn',
      reason: "it's a test",
    });
    store.set('poll:g1:test', { votes: { u: 1 } });
    store.close();
    store = new Store(file);
    assert.equal(store.cases('g1', 'u')[0].id, id);
    assert.equal(store.cases('g2', 'u').length, 0);
    assert.equal(store.get('poll:g1:test').votes.u, 1);
    assert.equal(store.list('poll:g1:').length, 1);
    assert.equal(store.list('poll:g2:').length, 0);
    store.delete('poll:g1:test');
    assert.equal(store.get('poll:g1:test'), null);
  } finally {
    store?.close();
    for (const suffix of ['', '-wal', '-shm']) rmSync(`${file}${suffix}`, { force: true });
    rmdirSync(directory);
  }
});

test('mutex serializes a resource and continues after a failure', async () => {
  const mutex = new KeyedMutex();
  const events = [];
  const first = mutex.run('one', async () => {
    events.push('a');
    await new Promise((resolve) => setImmediate(resolve));
    events.push('b');
    throw new Error('failed');
  });
  const second = mutex.run('one', async () => {
    events.push('c');
  });
  await Promise.allSettled([first, second]);
  assert.deepEqual(events, ['a', 'b', 'c']);
  assert.equal(await mutex.run('one', async () => 42), 42);
});

test('cooldowns and rolling windows have explicit expiry boundaries', () => {
  const cooldowns = new Cooldowns();
  assert.equal(cooldowns.take('g:u', 100, 1000), 0);
  assert.equal(cooldowns.take('g:u', 100, 1050), 50);
  assert.equal(cooldowns.take('g:u', 100, 1100), 0);
  const window = new SlidingWindow();
  assert.equal(window.hit('u', 100, 1000), 1);
  assert.equal(window.hit('u', 100, 1050), 2);
  assert.equal(window.hit('u', 100, 1100), 2);
});

test('Components V2 payloads use components exclusively and suppress mentions', () => {
  const payload = card('Title', 'a'.repeat(6000));
  const json = payload.components[0].toJSON();
  assert.equal(payload.flags & 32768, 32768);
  assert.equal(payload.content, undefined);
  assert.equal(payload.embeds, undefined);
  assert.deepEqual(payload.allowedMentions.parse, []);
  assert.ok(
    json.components
      .filter((item) => item.type === 10)
      .reduce((sum, item) => sum + item.content.length, 0) <= 4000,
  );
  for (const category of new Set(commands.map((command) => command.category)))
    helpCard(commands, category).components[0].toJSON();
});

test('configuration rejects invalid IDs, duplicate menus and unbounded guard settings', () => {
  const config = loadConfig({}, { credentials: false });
  assert.throws(() => validateSettings({ ...config, roles: { vip: 'abc' } }), /Discord ID/);
  assert.throws(
    () => validateSettings({ ...config, roleMenus: [config.roleMenus[0], config.roleMenus[0]] }),
    /unique/,
  );
  assert.throws(
    () => validateSettings({ ...config, guard: { ...config.guard, timeoutSeconds: 2419201 } }),
    /timeoutSeconds/,
  );
  assert.throws(
    () => loadConfig({ ENABLE_PREFIX: 'yes' }, { credentials: false }),
    /ENABLE_PREFIX/,
  );
});

test('the complete client constructs and shuts down without a Discord connection', async () => {
  const config = { ...loadConfig({}, { credentials: false }), databasePath: ':memory:' };
  const app = createApp(config);
  assert.equal(app.commands.length, 27);
  assert.ok(app.client.options.intents.has('GuildMembers'));
  await app.stop();
});

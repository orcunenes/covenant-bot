import test from 'node:test';
import assert from 'node:assert/strict';
import { Collection, PermissionsBitField, PermissionFlagsBits as P } from 'discord.js';
import { assertHierarchy, assertAssignableRole } from '../src/core/permissions.js';
import { changeCategoryRoles } from '../src/services/roles.js';
import { authorize } from '../src/core/router.js';
import { Cooldowns } from '../src/core/limits.js';

const role = (id, position, permissions = []) => ({
  id,
  position,
  managed: false,
  permissions: new PermissionsBitField(permissions),
  comparePositionTo(other) {
    return position - other.position;
  },
});
const member = (id, position, permissions = []) => ({
  id,
  permissions: new PermissionsBitField(permissions),
  roles: { highest: role(`${id}-role`, position), cache: new Collection() },
  manageable: true,
  moderatable: true,
  bannable: true,
});

test('moderation rejects equal hierarchy, self, owner and unreachable targets', () => {
  const guild = { id: 'g', ownerId: 'owner' };
  const actor = member('actor', 5);
  const me = member('bot', 10);
  assert.throws(() => assertHierarchy(actor, member('target', 5), me, guild), /aynı/);
  assert.throws(() => assertHierarchy(actor, actor, me, guild), /kendine/);
  assert.throws(() => assertHierarchy(actor, member('owner', 1), me, guild), /uygulanamaz/);
  assert.throws(() =>
    assertHierarchy(
      actor,
      { ...member('target', 2), moderatable: false },
      me,
      guild,
      'moderatable',
    ),
  );
  assert.doesNotThrow(() => assertHierarchy(member('owner', 1), member('target', 4), me, guild));
  assert.throws(
    () => assertHierarchy(member('owner', 1), member('target', 11), me, guild),
    /Bot rolünü/,
  );
});

test('self-service roles reject privileges, integrations, everyone and high roles', () => {
  const me = member('bot', 10);
  const guild = { id: 'g' };
  for (const permission of [P.Administrator, P.ManageRoles, P.ManageWebhooks, P.BanMembers])
    assert.throws(() => assertAssignableRole(role('r', 1, [permission]), me, guild), /yetkileri/);
  assert.throws(() => assertAssignableRole({ ...role('r', 1), managed: true }, me, guild));
  assert.throws(() => assertAssignableRole(role('g', 1), me, guild));
  assert.throws(() => assertAssignableRole(role('r', 10), me, guild));
  assert.doesNotThrow(() => assertAssignableRole(role('r', 1), me, guild));
});

test('role updates change only the selected category and reject forged values', async () => {
  const calls = [];
  const current = member('u', 1);
  current.roles.cache.set('old', role('old', 1)).set('staff-granted', role('staff-granted', 2));
  current.roles.add = async (id) => calls.push(['add', id]);
  current.roles.remove = async (id) => calls.push(['remove', id]);
  const guild = {
    id: 'g',
    roles: { fetch: async (id) => role(id, 1) },
    members: {
      fetchMe: async () => member('bot', 10, [P.ManageRoles]),
      fetch: async () => current,
    },
  };
  await changeCategoryRoles(guild, current, ['old', 'new'], ['new'], 'test');
  assert.deepEqual(calls, [
    ['add', 'new'],
    ['remove', 'old'],
  ]);
  await assert.rejects(
    changeCategoryRoles(guild, current, ['old', 'new'], ['staff-granted'], 'test'),
    /izin verdiği/,
  );
});

test('a failed role addition is surfaced and does not remove the current role', async () => {
  let removals = 0;
  const current = member('u', 1);
  current.roles.cache.set('old', role('old', 1));
  current.roles.add = async () => {
    throw new Error('Discord denied');
  };
  current.roles.remove = async () => {
    removals++;
  };
  const guild = {
    id: 'g',
    roles: { fetch: async (id) => role(id, 1) },
    members: {
      fetchMe: async () => member('bot', 10, [P.ManageRoles]),
      fetch: async () => current,
    },
  };
  await assert.rejects(
    changeCategoryRoles(guild, current, ['old', 'new'], ['new'], 'test'),
    /Discord denied/,
  );
  assert.equal(removals, 0);
});

test('command authorization re-fetches staff permissions instead of trusting cached interaction data', async () => {
  const fresh = member('staff', 5);
  const ctx = {
    user: fresh,
    member: member('staff', 5, [P.Administrator]),
    guild: { id: 'g', members: { fetch: async () => fresh } },
    channel: { permissionsFor: (value) => value.permissions },
    app: { config: { roles: {} }, cooldowns: new Cooldowns() },
    botMember: async () => member('bot', 10, [P.Administrator]),
  };
  await assert.rejects(authorize(ctx, { name: 'ban', permission: P.BanMembers }), /yetkin yok/);
  fresh.roles.cache.set('register-staff', {});
  ctx.app.config.roles.registerStaff = 'register-staff';
  await authorize(ctx, { name: 'kayit', permission: P.ManageRoles, registerStaff: true });
});

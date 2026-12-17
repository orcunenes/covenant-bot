import { PermissionFlagsBits as P } from 'discord.js';
import { assertAssignableRole, assertPermission } from '../core/permissions.js';
import { requireCondition } from '../core/errors.js';

export async function changeCategoryRoles(guild, member, categoryIds, selectedIds, reason) {
  const me = await guild.members.fetchMe({ force: true });
  assertPermission(me, P.ManageRoles, null, 'Botun Rolleri Yönet yetkisi eksik.');
  requireCondition(
    selectedIds.every((id) => categoryIds.includes(id)),
    'Bu rol panelin izin verdiği rollerden biri değil.',
  );
  for (const id of categoryIds)
    assertAssignableRole(await guild.roles.fetch(id, { force: true }), me, guild);
  const current = await guild.members.fetch({ user: member.id, force: true });
  const wanted = new Set(selectedIds);
  const add = selectedIds.filter((id) => !current.roles.cache.has(id));
  const remove = categoryIds.filter((id) => current.roles.cache.has(id) && !wanted.has(id));
  for (const id of add) await current.roles.add(id, reason);
  for (const id of remove) await current.roles.remove(id, reason);
}

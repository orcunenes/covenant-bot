import { PermissionFlagsBits as P } from 'discord.js';
import { requireCondition } from './errors.js';

export function assertPermission(
  member,
  permission,
  channel,
  message = 'Bu işlem için yetkin yok.',
) {
  requireCondition(
    member && (channel ? channel.permissionsFor(member) : member.permissions)?.has(permission),
    message,
  );
}

export function assertHierarchy(actor, target, me, guild, capability) {
  requireCondition(target.id !== actor.id, 'Bu işlemi kendine uygulayamazsın.');
  requireCondition(
    target.id !== me.id && target.id !== guild.ownerId,
    'Bu üyeye işlem uygulanamaz.',
  );
  requireCondition(
    actor.id === guild.ownerId || actor.roles.highest.comparePositionTo(target.roles.highest) > 0,
    'Hedef üyenin rolü seninle aynı veya daha yüksek.',
  );
  requireCondition(
    me.roles.highest.comparePositionTo(target.roles.highest) > 0,
    'Bot rolünü hedef üyenin rollerinin üstüne taşı.',
  );
  if (capability)
    requireCondition(
      target[capability],
      'Bot bu üyeye işlem uygulayamıyor; yetkileri ve rol sırasını kontrol et.',
    );
}

const dangerous = [
  P.Administrator,
  P.ManageGuild,
  P.ManageRoles,
  P.ManageChannels,
  P.ManageWebhooks,
  P.BanMembers,
  P.KickMembers,
  P.ModerateMembers,
  P.ManageMessages,
  P.MentionEveryone,
  P.ManageThreads,
  P.ManageEvents,
  P.MuteMembers,
  P.DeafenMembers,
  P.MoveMembers,
];

export function assertAssignableRole(role, me, guild) {
  requireCondition(
    role && role.id !== guild.id && !role.managed,
    'Rol bulunamadı veya bu rol bot tarafından yönetilemez.',
  );
  requireCondition(
    me.roles.highest.comparePositionTo(role) > 0,
    'Verilecek rol bot rolünün altında olmalı.',
  );
  requireCondition(
    !dangerous.some((permission) => role.permissions.has(permission)),
    'Bu rol yönetim yetkileri içeriyor; panel veya kayıt rolü olarak kullanılamaz.',
  );
}

import { AuditLogEvent, PermissionFlagsBits as P } from 'discord.js';
import { SlidingWindow } from '../core/limits.js';
import { sendLog } from './audit.js';
import { logger } from '../core/logger.js';

export function hasInvite(content) {
  return /(?:^|[\s<(])(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/[a-z0-9-]+/i.test(
    content,
  );
}

export function createGuard(app) {
  const windows = new SlidingWindow();
  const exempt = (member) =>
    !member ||
    member.id === member.guild.ownerId ||
    member.user.bot ||
    member.permissions.has(P.ManageGuild) ||
    app.config.guard.exemptUserIds.includes(member.id) ||
    app.config.guard.exemptRoleIds.some((id) => member.roles.cache.has(id));
  const actions = new Set([
    AuditLogEvent.ChannelDelete,
    AuditLogEvent.RoleDelete,
    AuditLogEvent.MemberBanAdd,
    AuditLogEvent.MemberKick,
  ]);
  return {
    prune() {
      windows.prune(300000);
    },
    async message(message) {
      if (message.author.bot || message.guildId !== app.config.guildId) return false;
      const enabled =
        app.store.get(`guard:${message.guildId}`)?.enabled ?? app.config.guard.enabled;
      if (!enabled || exempt(message.member)) return false;
      const settings = app.config.guard;
      const count = windows.hit(
        `spam:${message.guildId}:${message.author.id}`,
        settings.spamWindowSeconds * 1000,
      );
      const invite = settings.blockInvites && hasInvite(message.content);
      const spam = count >= settings.spamThreshold;
      if (!invite && !spam) return false;
      let deleted = false;
      if (message.deletable) {
        try {
          await message.delete();
          deleted = true;
        } catch (error) {
          logger.error('guard.delete', error);
        }
      }
      let timedOut = false;
      if (
        spam &&
        message.member?.moderatable &&
        !app.cooldowns.take(
          `guard-timeout:${message.guildId}:${message.author.id}`,
          settings.timeoutSeconds * 1000,
        )
      ) {
        try {
          await message.member.timeout(settings.timeoutSeconds * 1000, 'Covenant: spam koruması');
          timedOut = true;
        } catch (error) {
          logger.error('guard.timeout', error);
        }
      }
      const suppress = app.cooldowns.take(
        `guard-alert:${message.guildId}:${message.author.id}`,
        10000,
      );
      if (suppress && !timedOut) return true;
      await sendLog(
        app,
        message.guild,
        'guard',
        invite ? 'Davet bağlantısı tespit edildi' : 'Spam tespit edildi',
        `<@${message.author.id}> · <#${message.channelId}>\n**Mesaj silindi:** ${deleted ? 'Evet' : 'Hayır'}\n**Kısıtlama uygulandı:** ${timedOut ? 'Evet' : 'Hayır'}`,
      );
      return true;
    },
    async audit(entry, guild) {
      if (
        guild.id !== app.config.guildId ||
        !actions.has(entry.action) ||
        !entry.executorId ||
        entry.executorId === app.client.user.id ||
        Date.now() - entry.createdTimestamp > 30000
      )
        return;
      const actor = await guild.members.fetch(entry.executorId).catch((error) => {
        if (error.code === 10007) return null;
        throw error;
      });
      if (
        entry.executorId === guild.ownerId ||
        app.config.guard.exemptUserIds.includes(entry.executorId) ||
        (actor && app.config.guard.exemptRoleIds.some((id) => actor.roles.cache.has(id)))
      )
        return;
      if (app.cooldowns.take(`audit-entry:${entry.id}`, 60000)) return;
      const count = windows.hit(
        `audit:${guild.id}:${entry.executorId}`,
        app.config.guard.auditWindowSeconds * 1000,
      );
      if (
        count < app.config.guard.auditThreshold ||
        app.cooldowns.take(`audit-alert:${guild.id}:${entry.executorId}`, 60000)
      )
        return;
      await sendLog(
        app,
        guild,
        'guard',
        'Toplu yönetim işlemi uyarısı',
        `<@${entry.executorId}> kısa sürede **${count}** silme/çıkarma/yasaklama işlemi yaptı.\n**Son denetim kaydı:** \`${entry.id}\`\n**İşlem türü:** ${entry.action}\nYetkili incelemesi gerekiyor. Otomatik rol silme veya ceza uygulanmadı.`,
      );
    },
  };
}

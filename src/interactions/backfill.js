import { PermissionFlagsBits as P } from 'discord.js';
import { assertAssignableRole, assertPermission } from '../core/permissions.js';
import { requireCondition } from '../core/errors.js';
import { card, colors } from '../ui/card.js';
import { recordAction } from '../services/audit.js';
import { logger } from '../core/logger.js';

export const backfill = {
  namespace: 'backfill',
  async execute(ctx, [id, action]) {
    requireCondition(
      ctx.source.isButton() && ['apply', 'cancel'].includes(action),
      'Geçersiz rol dağıtımı.',
    );
    await ctx.defer();
    return ctx.app.mutex.run(`backfill:${ctx.guild.id}`, async () => {
      const key = `backfill:${ctx.guild.id}:${id}`;
      const job = ctx.app.store.get(key);
      requireCondition(
        job && job.ownerId === ctx.user.id && job.expires > Date.now() && !job.done,
        'Bu panelin süresi dolmuş, işlenmiş veya başka bir yetkiliye ait.',
      );
      assertPermission(ctx.member, P.Administrator);
      if (action === 'cancel') {
        ctx.app.store.delete(key);
        await ctx.source.message.edit(card('İşlem iptal edildi', 'Rol dağıtımı yapılmadı.'));
        return ctx.reply('İptal edildi.');
      }
      const me = await ctx.botMember();
      assertPermission(me, P.ManageRoles);
      requireCondition(
        ctx.app.config.roles.unregistered === job.roleId,
        'Rol ayarları değişti; yeni bir önizleme oluştur.',
      );
      assertAssignableRole(await ctx.guild.roles.fetch(job.roleId, { force: true }), me, ctx.guild);
      ctx.app.store.set(key, { ...job, done: true });
      await ctx.source.message.edit(
        card('Rol dağıtımı sürüyor', `${job.ids.length} üye kontrol ediliyor…`),
      );
      let added = 0;
      let skipped = 0;
      let failed = 0;
      for (const userId of job.ids) {
        await ctx.app.mutex.run(`roles:${ctx.guild.id}:${userId}`, async () => {
          try {
            const member = await ctx.guild.members.fetch({ user: userId, force: true });
            assertAssignableRole(
              await ctx.guild.roles.fetch(job.roleId, { force: true }),
              await ctx.botMember(),
              ctx.guild,
            );
            if (
              member.user.bot ||
              member.id === ctx.guild.ownerId ||
              member.roles.cache.size !== 1 ||
              me.roles.highest.comparePositionTo(member.roles.highest) <= 0
            ) {
              skipped++;
              return;
            }
            await member.roles.add(job.roleId, `Covenant rolsüz üye dağıtımı: ${ctx.user.id}`);
            added++;
          } catch (error) {
            failed++;
            logger.error('backfill.member', error);
          }
        });
      }
      await recordAction(
        ctx,
        'role-backfill',
        ctx.guild.id,
        `${added} eklendi; ${skipped} atlandı; ${failed} başarısız`,
      );
      const result = card(
        'Rol dağıtımı tamamlandı',
        `**Rol verildi:** ${added}\n**Atlandı:** ${skipped}\n**Başarısız:** ${failed}\nKalan üyeler için /everyone komutunu yeniden kullanabilirsin.`,
        { color: failed ? colors.warning : colors.success },
      );
      await ctx.source.message.edit(result);
      return ctx.reply(result);
    });
  },
};

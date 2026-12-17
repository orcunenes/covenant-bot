import { randomBytes } from 'node:crypto';
import { ButtonStyle, PermissionFlagsBits as P } from 'discord.js';
import { assertAssignableRole } from '../core/permissions.js';
import { requireCondition } from '../core/errors.js';
import { card, row, button } from '../ui/card.js';

export const backfillCommand = {
  name: 'everyone',
  description: 'Rolsüz üyeler için kayıtsız rolü dağıtımını önizle',
  category: 'Kayıt',
  permission: P.Administrator,
  botPermissions: [P.ManageRoles],
  cooldown: 30000,
  async execute(ctx) {
    const roleId = ctx.app.config.roles.unregistered;
    requireCondition(roleId, 'Kayıtsız rolü ayarlanmadı.');
    assertAssignableRole(
      await ctx.guild.roles.fetch(roleId, { force: true }),
      await ctx.botMember(),
      ctx.guild,
    );
    const members = await ctx.guild.members.fetch();
    const candidates = members.filter(
      (member) =>
        !member.user.bot && member.id !== ctx.guild.ownerId && member.roles.cache.size === 1,
    );
    requireCondition(candidates.size, 'Kayıtsız rolü bekleyen rolsüz üye yok.');
    const id = randomBytes(6).toString('hex');
    const ids = [...candidates.keys()].slice(0, 100);
    ctx.app.store.set(`backfill:${ctx.guild.id}:${id}`, {
      ownerId: ctx.user.id,
      ids,
      roleId,
      expires: Date.now() + 120000,
    });
    return ctx.reply(
      card(
        'Kayıtsız rolü • Önizleme',
        `**${candidates.size}** rolsüz üye bulundu.\nBu işlem ilk **${ids.length}** üyeye <@&${roleId}> rolünü verir.\nDevam etmeden önce her üyenin rolleri yeniden kontrol edilir. Panel 2 dakika geçerlidir.`,
        {
          rows: [
            row(
              button(`backfill:${id}:apply`, 'Bu gruba rol ver', ButtonStyle.Primary),
              button(`backfill:${id}:cancel`, 'İptal', ButtonStyle.Secondary),
            ),
          ],
        },
      ),
    );
  },
};

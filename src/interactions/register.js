import { PermissionFlagsBits as P } from 'discord.js';
import { card, colors } from '../ui/card.js';
import { assertHierarchy } from '../core/permissions.js';
import { requireCondition } from '../core/errors.js';
import { changeCategoryRoles } from '../services/roles.js';
import { recordAction } from '../services/audit.js';

export const register = {
  namespace: 'register',
  async execute(ctx, [id, gender]) {
    requireCondition(
      ctx.source.isButton() && ['male', 'female'].includes(gender),
      'Geçersiz kayıt işlemi.',
    );
    await ctx.defer();
    return ctx.app.mutex.run(`registration:${ctx.guild.id}:${id}`, async () => {
      const key = `registration:${ctx.guild.id}:${id}`;
      const request = ctx.app.store.get(key);
      requireCondition(
        request && request.expires > Date.now() && !request.done,
        'Kayıt panelinin süresi dolmuş veya kayıt tamamlanmış.',
      );
      requireCondition(request.staffId === ctx.user.id, 'Bu kayıt paneli başka bir yetkiliye ait.');
      const settings = ctx.app.config.roles;
      requireCondition(
        ctx.member.permissions.has(P.ManageRoles) ||
          ctx.member.roles.cache.has(settings.registerStaff),
        'Kayıt yetkin artık bulunmuyor.',
      );
      const target = await ctx.guild.members.fetch({ user: request.targetId, force: true });
      assertHierarchy(ctx.member, target, await ctx.botMember(), ctx.guild, 'manageable');
      requireCondition(settings.registered && settings[gender], 'Kayıt rolleri eksik.');
      const all = [
        ...new Set(
          [settings.registered, settings.unregistered, settings.male, settings.female].filter(
            Boolean,
          ),
        ),
      ];
      await ctx.app.mutex.run(`roles:${ctx.guild.id}:${target.id}`, () =>
        changeCategoryRoles(
          ctx.guild,
          target,
          all,
          [settings.registered, settings[gender]],
          `Kayıt: ${ctx.user.id}`,
        ),
      );
      ctx.app.store.set(key, { ...request, done: true });
      await recordAction(
        ctx,
        'register',
        target.id,
        gender === 'male' ? 'Erkek kaydı' : 'Kadın kaydı',
      );
      await ctx.source.message.edit(
        card('Kayıt tamamlandı', `<@${target.id}> kaydedildi.\n**Yetkili:** <@${ctx.user.id}>`, {
          color: colors.success,
        }),
      );
      return ctx.reply(
        card('Kayıt başarılı', `<@${target.id}> için roller güncellendi.`, {
          color: colors.success,
        }),
      );
    });
  },
};

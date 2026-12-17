import { card, colors } from '../ui/card.js';
import { requireCondition } from '../core/errors.js';
import { changeCategoryRoles } from '../services/roles.js';

export const roles = {
  namespace: 'roles',
  async execute(ctx, [key]) {
    requireCondition(ctx.source.isStringSelectMenu(), 'Geçersiz rol menüsü.');
    await ctx.defer();
    const menu = ctx.app.config.roleMenus.find((item) => item.key === key);
    requireCondition(menu?.roles.length, 'Bu rol menüsü artık kullanılmıyor.');
    const selected = [...new Set(ctx.source.values)];
    requireCondition(
      menu.multiple || selected.length <= 1,
      'Bu kategoride en fazla bir rol seçebilirsin.',
    );
    await ctx.app.mutex.run(`roles:${ctx.guild.id}:${ctx.user.id}`, () =>
      changeCategoryRoles(
        ctx.guild,
        ctx.member,
        menu.roles.map((role) => role.id),
        selected,
        `Rol menüsü: ${ctx.user.id}`,
      ),
    );
    return ctx.reply(
      card(
        'Rollerin güncellendi',
        'Seçtiğin roller uygulandı. Diğer kategorilerdeki rollerin korundu.',
        { color: colors.success },
      ),
    );
  },
};

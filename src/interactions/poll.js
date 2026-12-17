import { PermissionFlagsBits as P } from 'discord.js';
import { card, colors } from '../ui/card.js';
import { requireCondition } from '../core/errors.js';
import { castVote, pollCard, pollKey } from '../services/polls.js';

export const poll = {
  namespace: 'poll',
  async execute(ctx, [action, id, rawOption]) {
    requireCondition(
      ctx.source.isButton() && ['vote', 'close'].includes(action),
      'Geçersiz anket işlemi.',
    );
    await ctx.defer();
    return ctx.app.mutex.run(`poll:${ctx.guild.id}:${id}`, async () => {
      const key = pollKey(ctx.guild.id, id);
      const current = ctx.app.store.get(key);
      requireCondition(
        current &&
          current.guildId === ctx.guild.id &&
          current.messageId === ctx.source.message.id &&
          current.channelId === ctx.channel.id,
        'Bu anket bulunamadı.',
      );
      requireCondition(!current.closed, 'Bu anket kapatılmış.');
      let updated;
      if (action === 'close') {
        requireCondition(
          current.creatorId === ctx.user.id ||
            ctx.channel.permissionsFor(ctx.member).has(P.ManageMessages),
          'Anketi yalnızca oluşturan kişi veya bir moderatör kapatabilir.',
        );
        updated = { ...current, closed: true };
      } else {
        requireCondition(/^\d$/.test(rawOption || ''), 'Geçersiz oy.');
        updated = castVote(current, ctx.user.id, Number(rawOption));
      }
      ctx.app.store.set(key, updated);
      await ctx.source.message.edit(pollCard(updated));
      return ctx.reply(
        card(
          action === 'close' ? 'Anket kapatıldı' : 'Oyun kaydedildi',
          action === 'close'
            ? 'Sonuçlar anket mesajında gösteriliyor.'
            : 'Seçimini değiştirmek için başka bir seçenek kullanabilirsin.',
          { color: colors.success },
        ),
      );
    });
  },
};

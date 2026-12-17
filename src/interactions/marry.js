import { card, colors } from '../ui/card.js';
import { requireCondition } from '../core/errors.js';

export const marry = {
  namespace: 'marry',
  async execute(ctx, [id, answer]) {
    requireCondition(
      ctx.source.isButton() && ['accept', 'decline'].includes(answer),
      'Geçersiz teklif.',
    );
    await ctx.defer();
    return ctx.app.mutex.run(`marriage:${ctx.guild.id}:${id}`, async () => {
      const key = `marriage:${ctx.guild.id}:${id}`;
      const request = ctx.app.store.get(key);
      requireCondition(
        request &&
          request.expires > Date.now() &&
          !request.done &&
          request.messageId === ctx.source.message.id &&
          request.channelId === ctx.channel.id,
        'Bu teklifin süresi dolmuş veya yanıtlanmış.',
      );
      requireCondition(
        request.to === ctx.user.id,
        'Bu teklif yalnızca teklif edilen kişi tarafından yanıtlanabilir.',
      );
      ctx.app.store.set(key, { ...request, done: true, answer });
      const accepted = answer === 'accept';
      await ctx.source.message.edit(
        card(
          accepted ? 'Birlikte yeni bir hikâye' : 'Teklif yanıtlandı',
          accepted
            ? `<@${request.from}> ve <@${request.to}> evlendi! 💍\nTamamen eğlence amaçlıdır.`
            : `<@${request.to}> teklifi nazikçe reddetti.`,
          { color: accepted ? colors.success : colors.info },
        ),
      );
      return ctx.reply(
        card('Yanıtın kaydedildi', accepted ? 'Mutluluklar! 💍' : 'Teklif reddedildi.'),
      );
    });
  },
};

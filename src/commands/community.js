import { randomBytes, randomInt } from 'node:crypto';
import { PermissionFlagsBits as P } from 'discord.js';
import { stringOption, userOption } from '../core/commands.js';
import { requireCondition } from '../core/errors.js';
import { card, safe } from '../ui/card.js';
import { rolePanel, ticketPanel, marriageCard } from '../ui/panels.js';
import { newPoll, pollCard, pollKey } from '../services/polls.js';

async function publishPanel(ctx, key, payload) {
  const storageKey = `panel:${ctx.guild.id}:${ctx.channel.id}:${key}`;
  const previous = ctx.app.store.get(storageKey);
  if (previous) {
    const message = await ctx.channel.messages.fetch(previous.messageId).catch((error) => {
      if (error.code === 10008) return null;
      throw error;
    });
    if (message) {
      await message.edit(payload);
      return message;
    }
  }
  const message = await ctx.channel.send(payload);
  ctx.app.store.set(storageKey, { messageId: message.id });
  return message;
}

export const communityCommands = [
  {
    name: 'panel',
    description: 'Rol veya destek panelini bu kanalda yayınla',
    category: 'Topluluk',
    permission: P.ManageGuild,
    botPermissions: [P.SendMessages, P.ReadMessageHistory],
    options: [stringOption('tur', 'Panel türü', { required: true, choices: ['roller', 'destek'] })],
    usage: 'panel roller|destek',
    async execute(ctx) {
      return ctx.app.mutex.run(`panel:${ctx.channel.id}`, async () => {
        if (ctx.args.tur === 'destek') {
          requireCondition(
            ctx.app.config.tickets.categoryId && ctx.app.config.tickets.supportRoleId,
            'Önce destek ayarlarını doldur.',
          );
          await publishPanel(ctx, 'ticket', ticketPanel());
        } else {
          const menus = ctx.app.config.roleMenus.filter((menu) => menu.roles.length);
          requireCondition(
            menus.length,
            'Önce config/local.json dosyasındaki rol menülerini doldur.',
          );
          for (const menu of menus) await publishPanel(ctx, menu.key, rolePanel(menu));
        }
        return ctx.reply(card('Panel hazır', 'Panel bu kanalda yayınlandı veya güncellendi.'));
      });
    },
  },
  {
    name: 'anket',
    aliases: ['poll'],
    description: 'Butonlarla oylanabilen kalıcı bir anket oluştur',
    category: 'Topluluk',
    permission: P.ManageMessages,
    botPermissions: [P.SendMessages],
    options: [
      stringOption('soru', 'Anket sorusu', { required: true, length: 250 }),
      stringOption('secenekler', '2–5 seçenek; | ile ayır', {
        required: true,
        rest: true,
        length: 410,
      }),
    ],
    usage: 'anket "Hangi oyun?" Valorant | Minecraft | CS2',
    async execute(ctx) {
      const poll = newPoll(
        ctx.guild.id,
        ctx.user.id,
        ctx.args.soru,
        ctx.args.secenekler.split('|').map((item) => item.trim()),
      );
      const key = pollKey(ctx.guild.id, poll.id);
      ctx.app.store.set(key, { ...poll, channelId: ctx.channel.id });
      const message = await ctx.channel.send(pollCard(poll));
      ctx.app.store.set(key, { ...poll, channelId: ctx.channel.id, messageId: message.id });
      return ctx.reply(card('Anket yayınlandı', `[Ankete git](${message.url})`));
    },
  },
  {
    name: 'ima',
    description: 'Bir üyeye hafif bir şaka yap',
    category: 'Eğlence',
    cooldown: 300000,
    options: [userOption(false)],
    usage: 'ima [@üye]',
    async execute(ctx) {
      let target;
      if (ctx.args.uye) target = await ctx.target();
      else {
        const roleId = ctx.app.config.roles.random;
        if (roleId) await ctx.guild.members.fetch();
        const members = [...ctx.guild.members.cache.values()].filter(
          (member) =>
            !member.user.bot &&
            member.id !== ctx.user.id &&
            (!roleId || member.roles.cache.has(roleId)),
        );
        requireCondition(members.length, 'Uygun üye bulunamadı. Bir üyeyi etiketleyebilirsin.');
        target = members[randomInt(members.length)];
      }
      requireCondition(!target.user.bot, 'Bir insan üye seç.');
      const jokes = [
        'AFK rekorunu kırmaya bir kahve kaldı.',
        'Pingin düşük, bahanelerin yüksek.',
        'Bugün de sunucuya giriş yaparak büyük başarı elde ettin.',
        'Hazır mısın? Yine beş dakika dedin.',
      ];
      return ctx.reply(
        card('Covenant • Tatlı atışma', `<@${target.id}>\n${jokes[randomInt(jokes.length)]}`),
      );
    },
  },
  {
    name: 'evlen',
    description: 'Bir üyeye kabul butonlu eğlencelik teklif gönder',
    category: 'Eğlence',
    cooldown: 60000,
    botPermissions: [P.SendMessages],
    options: [userOption()],
    usage: 'evlen @üye',
    async execute(ctx) {
      const target = await ctx.target();
      requireCondition(
        target.id !== ctx.user.id && !target.user.bot,
        'Kendin veya bir bot yerine başka bir üye seç.',
      );
      const id = randomBytes(6).toString('hex');
      const request = { from: ctx.user.id, to: target.id, expires: Date.now() + 120000 };
      const key = `marriage:${ctx.guild.id}:${id}`;
      ctx.app.store.set(key, request);
      const message = await ctx.channel.send(marriageCard(request, id));
      ctx.app.store.set(key, { ...request, channelId: ctx.channel.id, messageId: message.id });
      return ctx.reply(
        card(
          'Teklif gönderildi',
          `<@${target.id}> kabul veya ret butonunu kullanabilir.\n[Mesaja git](${message.url})`,
        ),
      );
    },
  },
  {
    name: 'guard',
    description: 'Koruma durumunu göster veya açıp kapat',
    category: 'Yönetim',
    permission: P.ManageGuild,
    options: [stringOption('durum', 'Koruma modu', { choices: ['durum', 'ac', 'kapat'] })],
    usage: 'guard [durum|ac|kapat]',
    async execute(ctx) {
      if (ctx.args.durum && ctx.args.durum !== 'durum')
        ctx.app.store.set(`guard:${ctx.guild.id}`, { enabled: ctx.args.durum === 'ac' });
      const enabled =
        ctx.app.store.get(`guard:${ctx.guild.id}`)?.enabled ?? ctx.app.config.guard.enabled;
      const guard = ctx.app.config.guard;
      return ctx.reply(
        card(
          'Covenant • Koruma',
          `**Mesaj koruması:** ${enabled ? 'Açık' : 'Kapalı'}\n**Davet engeli:** ${guard.blockInvites ? 'Açık' : 'Kapalı'}\n**Spam eşiği:** ${guard.spamWindowSeconds} saniyede ${guard.spamThreshold} mesaj\n**Kısıtlama:** ${guard.timeoutSeconds} saniye\n**Toplu yönetim işlemleri:** Denetim kaydından uyarı\n\nAyar dosyası: \`${safe('config/local.json')}\``,
        ),
      );
    },
  },
];

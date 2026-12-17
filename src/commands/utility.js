import { randomInt } from 'node:crypto';
import { StringSelectMenuBuilder } from 'discord.js';
import { userOption, stringOption, integerOption } from '../core/commands.js';
import { card, safe, row } from '../ui/card.js';

export function helpCard(commands, category = 'Genel', prefix = '.') {
  const categories = [...new Set(commands.map((command) => command.category))];
  const menu = new StringSelectMenuBuilder()
    .setCustomId('help:category')
    .setPlaceholder('Komut kategorisi seç')
    .addOptions(
      categories.map((name) => ({ label: name, value: name, default: name === category })),
    );
  return card(
    'Covenant • Komut merkezi',
    `**${category}**\n\n${commands
      .filter((command) => command.category === category)
      .map(
        (command) =>
          `**/${command.name}** · ${command.description}\n\`${prefix}${command.usage || command.name}\``,
      )
      .join(
        '\n\n',
      )}\n\nSlash komut yanıtlarını yalnızca sen görürsün. Yetkili işlemlerinde izinler yeniden kontrol edilir.`,
    { rows: [row(menu)] },
  );
}

export const utilityCommands = [
  {
    name: 'help',
    aliases: ['yardim', 'yardım'],
    description: 'Etkileşimli komut menüsünü aç',
    category: 'Genel',
    async execute(ctx) {
      return ctx.reply(helpCard(ctx.app.commands, 'Genel', ctx.app.config.prefix));
    },
  },
  {
    name: 'ping',
    description: 'Botun bağlantı durumunu göster',
    category: 'Genel',
    async execute(ctx) {
      return ctx.reply(
        card(
          'Bağlantı durumu',
          `**Gateway:** ${Math.max(0, Math.round(ctx.app.client.ws.ping))} ms\n**Çalışma süresi:** ${Math.floor(process.uptime() / 60)} dakika\n**Komut:** ${ctx.app.commands.length}`,
        ),
      );
    },
  },
  {
    name: 'userinfo',
    aliases: ['uye', 'üye'],
    description: 'Bir üyenin profilini göster',
    category: 'Genel',
    options: [userOption(false)],
    usage: 'userinfo [@üye]',
    async execute(ctx) {
      const target = await ctx.target();
      return ctx.reply(
        card(
          'Üye kartı',
          `**${safe(target.user.tag)}**\n**ID:** \`${target.id}\`\n**Hesap:** <t:${Math.floor(target.user.createdTimestamp / 1000)}:D>\n**Katılım:** ${target.joinedTimestamp ? `<t:${Math.floor(target.joinedTimestamp / 1000)}:D>` : 'Bilinmiyor'}\n**En yüksek rol:** <@&${target.roles.highest.id}>\n**Roller:** ${target.roles.cache.size - 1}\n[Avatarı aç](${target.displayAvatarURL({ size: 1024 })})`,
        ),
      );
    },
  },
  {
    name: 'serverinfo',
    aliases: ['sunucu'],
    description: 'Sunucu özetini göster',
    category: 'Genel',
    async execute(ctx) {
      return ctx.reply(
        card(
          'Sunucu kartı',
          `### ${safe(ctx.guild.name)}\n**Üyeler:** ${ctx.guild.memberCount}\n**Kanallar:** ${ctx.guild.channels.cache.size}\n**Roller:** ${ctx.guild.roles.cache.size}\n**Boost:** ${ctx.guild.premiumSubscriptionCount || 0}\n**Kuruluş:** <t:${Math.floor(ctx.guild.createdTimestamp / 1000)}:D>\n**Sunucu sahibi:** <@${ctx.guild.ownerId}>`,
        ),
      );
    },
  },
  {
    name: 'avatar',
    description: 'Bir üyenin avatar bağlantısını göster',
    category: 'Genel',
    options: [userOption(false)],
    usage: 'avatar [@üye]',
    async execute(ctx) {
      const target = await ctx.target();
      return ctx.reply(
        card(
          'Avatar',
          `**${safe(target.displayName)}**\n[Avatarı tam boyutta aç](${target.displayAvatarURL({ size: 4096 })})`,
        ),
      );
    },
  },
  {
    name: 'zar',
    aliases: ['roll'],
    description: 'Bir zar at',
    category: 'Eğlence',
    options: [integerOption('yuz', 'Zarın yüz sayısı', 2, 1000, false)],
    usage: 'zar [2-1000]',
    async execute(ctx) {
      const sides = ctx.args.yuz || 6;
      return ctx.reply(card('Zarlar atıldı', `**d${sides} → ${randomInt(1, sides + 1)}**`));
    },
  },
  {
    name: 'yazitura',
    aliases: ['coinflip'],
    description: 'Yazı tura at',
    category: 'Eğlence',
    async execute(ctx) {
      return ctx.reply(card('Şansını dene', `## ${randomInt(2) ? 'Yazı' : 'Tura'}`));
    },
  },
  {
    name: '8ball',
    description: 'Sihirli küreye bir soru sor',
    category: 'Eğlence',
    options: [stringOption('soru', 'Sorun', { required: true, rest: true, length: 250 })],
    usage: '8ball soru',
    async execute(ctx) {
      const answers = [
        'Kesinlikle evet.',
        'İyi görünüyor.',
        'Biraz daha düşün.',
        'Şimdi değil.',
        'Şansını denemeye değer.',
        'Buna güvenme.',
      ];
      return ctx.reply(
        card('Sihirli küre', `**${safe(ctx.args.soru)}**\n\n${answers[randomInt(answers.length)]}`),
      );
    },
  },
];

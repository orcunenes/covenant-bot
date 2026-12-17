import { card, colors } from '../ui/card.js';
import { createContext } from './context.js';
import { interactionArguments, parseArguments } from './commands.js';
import { assertPermission } from './permissions.js';
import { UserError, requireCondition } from './errors.js';
import { logger } from './logger.js';
import { interactions } from '../interactions/index.js';

export async function reportError(ctx, error) {
  if (!(error instanceof UserError)) logger.error('interaction.failed', error);
  const known = {
    50013: 'Botun gerekli yetkisi yok. Kanal izinlerini ve rol sırasını kontrol et.',
    50001: 'Bot bu kanala veya kaynağa erişemiyor.',
    10007: 'Üye artık sunucuda değil.',
    10026: 'Bu kullanıcı için yasak kaydı bulunamadı.',
    10011: 'Yapılandırılmış rol bulunamadı.',
  };
  const message =
    error instanceof UserError
      ? error.message
      : known[error.code] ||
        'İşlem tamamlanamadı. Bir kısmı uygulanmış olabilir; durumu kontrol edip tekrar dene.';
  try {
    await ctx.reply(card('İşlem gerçekleştirilemedi', message, { color: colors.danger }));
  } catch (replyError) {
    logger.error('error.reply', replyError);
  }
}

export async function authorize(ctx, command) {
  ctx.member = await ctx.guild.members.fetch({ user: ctx.user.id, force: true });
  if (command.permission) {
    const registrationStaff =
      command.registerStaff && ctx.member.roles.cache.has(ctx.app.config.roles.registerStaff);
    if (!registrationStaff) assertPermission(ctx.member, command.permission, ctx.channel);
  }
  const me = await ctx.botMember();
  for (const permission of command.botPermissions || [])
    assertPermission(
      me,
      permission,
      ctx.channel,
      'Botun bu işlem için gerekli sunucu veya kanal yetkisi eksik.',
    );
  const cooldown = ctx.app.cooldowns.take(
    `command:${ctx.guild.id}:${ctx.user.id}:${command.name}`,
    command.cooldown ?? 2000,
  );
  requireCondition(
    !cooldown,
    `Bu komutu ${Math.ceil(cooldown / 1000)} saniye sonra tekrar kullanabilirsin.`,
  );
}

export async function routeMessage(app, message) {
  if (
    !app.config.enablePrefix ||
    !message.content.startsWith(app.config.prefix) ||
    message.author.bot ||
    message.guildId !== app.config.guildId
  )
    return;
  const input = message.content.slice(app.config.prefix.length).trim();
  const name = input.split(/\s/, 1)[0].toLowerCase();
  const command = app.lookup.get(name);
  if (!command) return;
  const ctx = createContext(app, message, {}, command);
  try {
    ctx.args = parseArguments(command, input.slice(name.length).trim());
    await authorize(ctx, command);
    await command.execute(ctx);
  } catch (error) {
    await reportError(ctx, error);
  }
}

export async function routeInteraction(app, interaction) {
  if (
    !interaction.inGuild() ||
    interaction.guildId !== app.config.guildId ||
    !interaction.isRepliable()
  )
    return;
  const ctx = createContext(app, interaction);
  try {
    if (interaction.isChatInputCommand()) {
      await ctx.defer();
      const command = app.lookup.get(interaction.commandName);
      requireCondition(command, 'Komut artık bulunmuyor. Slash komutlarını yeniden kaydet.');
      const next = createContext(
        app,
        interaction,
        interactionArguments(command, interaction),
        command,
      );
      await authorize(next, command);
      await command.execute(next);
      return;
    }
    if (
      !interaction.isButton() &&
      !interaction.isStringSelectMenu() &&
      !interaction.isModalSubmit()
    )
      return;
    if (!interaction.isModalSubmit())
      requireCondition(
        interaction.message.author.id === app.client.user.id,
        'Bu panel başka bir uygulamaya ait.',
      );
    const [namespace, ...parts] = interaction.customId.split(':');
    const handler = interactions.get(namespace);
    requireCondition(handler, 'Bu panel eski sürüme ait; paneli yeniden oluştur.');
    const remaining = app.cooldowns.take(`component:${ctx.guild.id}:${ctx.user.id}`, 900);
    requireCondition(!remaining, 'Bir saniye bekleyip tekrar dene.');
    if (!(namespace === 'ticket' && parts[0] === 'open') && namespace !== 'help') await ctx.defer();
    ctx.member = await ctx.guild.members.fetch({ user: ctx.user.id, force: true });
    await handler.execute(ctx, parts);
  } catch (error) {
    await reportError(ctx, error);
  }
}

import { joinVoiceChannel, entersState, VoiceConnectionStatus } from '@discordjs/voice';
import { logger } from '../core/logger.js';

export async function connectVoice(app, guild) {
  if (!app.config.voiceChannelId) return null;
  const channel = await guild.channels.fetch(app.config.voiceChannelId);
  if (!channel?.isVoiceBased()) throw new Error('Configured voice channel is invalid.');
  const connection = joinVoiceChannel({
    channelId: channel.id,
    guildId: guild.id,
    adapterCreator: guild.voiceAdapterCreator,
    selfDeaf: true,
    selfMute: true,
  });
  connection.on('error', (error) => logger.error('voice.connection', error));
  connection.on(VoiceConnectionStatus.Disconnected, () => {
    Promise.race([
      entersState(connection, VoiceConnectionStatus.Signalling, 5000),
      entersState(connection, VoiceConnectionStatus.Connecting, 5000),
    ]).catch((error) => {
      logger.error('voice.disconnected', error);
      if (connection.state.status !== VoiceConnectionStatus.Destroyed) connection.destroy();
    });
  });
  try {
    await entersState(connection, VoiceConnectionStatus.Ready, 20000);
  } catch (error) {
    connection.destroy();
    throw error;
  }
  return connection;
}

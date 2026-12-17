import { helpCard } from '../commands/utility.js';
import { requireCondition } from '../core/errors.js';

export const help = {
  namespace: 'help',
  async execute(ctx) {
    const interaction = ctx.source;
    requireCondition(
      interaction.isStringSelectMenu() && interaction.customId === 'help:category',
      'Geçersiz yardım menüsü.',
    );
    const category = interaction.values[0];
    requireCondition(
      ctx.app.commands.some((command) => command.category === category),
      'Geçersiz kategori.',
    );
    return interaction.update(helpCard(ctx.app.commands, category, ctx.app.config.prefix));
  },
};

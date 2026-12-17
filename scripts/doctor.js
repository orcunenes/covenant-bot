import { loadConfig } from '../src/config.js';
import { commands } from '../src/commands/index.js';
import { slashData, registry } from '../src/core/commands.js';
import { card } from '../src/ui/card.js';
import { Store } from '../src/core/database.js';

try {
  const offline = process.argv.includes('--offline');
  const config = loadConfig(process.env, { credentials: !offline });
  registry(commands);
  for (const command of commands) slashData(command).toJSON();
  card('Covenant', 'Component verification').components[0].toJSON();
  const store = new Store(':memory:');
  store.set('check', { ok: true });
  if (!store.get('check').ok) throw new Error('SQLite verification failed.');
  store.close();
  console.log(`PASS: ${commands.length} commands, Components V2, SQLite, configuration schema.`);
  console.log(
    `Node: ${process.version} | Prefix: ${config.enablePrefix ? config.prefix : 'disabled'} | Configured role menus: ${config.roleMenus.filter((menu) => menu.roles.length).length}`,
  );
  console.log(
    'No Discord connection was made. Channel permissions and live interactions need a server smoke test.',
  );
  if (offline) console.log('Offline mode: token and guild credentials were not required.');
} catch (error) {
  console.error(`Doctor: ${error.message}`);
  process.exitCode = 1;
}

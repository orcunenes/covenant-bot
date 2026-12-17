# covenant-bot

Discord bot for a Turkish community server. It replaces the four separate bots I used to run for moderation, protection, logging and fun.

Every command works as a slash command and with a prefix, so `/ban` and `.ban` do the same thing. Bot messages are in Turkish.

## Commands

| Group        | Commands                                                                                       |
| ------------ | ---------------------------------------------------------------------------------------------- |
| Moderation   | `ban`, `unban`, `kick`, `mute`, `unmute`, `warn`, `cases`, `sil`, `slowmode`, `lock`, `unlock` |
| Registration | `kayit`, `vip`, `everyone`                                                                     |
| Server       | `panel` (role and ticket panels), `anket` (polls), `guard`                                     |
| Info         | `help`, `ping`, `userinfo`, `serverinfo`, `avatar`                                             |
| Fun          | `ima`, `evlen`, `zar`, `yazitura`, `8ball`                                                     |

It also logs joins, leaves, message edits and deletes, role, channel and voice changes. The guard can delete invite links, time out spammers and warn about mass bans or channel deletions.

## Setup

You need Node.js 22.14 or later.

1. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications) and turn on **Server Members Intent** and **Message Content Intent**.
2. Invite it with the `bot` and `applications.commands` scopes, and place its role above the roles it manages.
3. Install and create your config files:

   ```bash
   npm install
   cp .env.example .env
   cp config/example.json config/local.json
   ```

4. Fill in `DISCORD_TOKEN`, `CLIENT_ID` and `GUILD_ID` in `.env`, and your role and channel IDs in `config/local.json`.
5. Register the commands and start the bot:

   ```bash
   npm run deploy
   npm start
   ```

`npm run doctor` checks the configuration without connecting to Discord.

## Project structure

```text
src/commands/      commands
src/interactions/  buttons, menus and modals
src/services/      moderation, polls, tickets, guard, roles
src/events/        logging
src/ui/            message components
src/core/          routing, permissions, database
test/              tests, run with npm test
```

Data is kept in a local SQLite file, so run one copy of the bot per server.

## Built with

Node.js, discord.js 14, SQLite

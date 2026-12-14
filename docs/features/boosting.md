# Server Boosting

Nitro comes with 2 Server Boosts, as on Discord. People apply them from the client's own Server Boosts page or the boost button in a server, and the boost is real: it counts towards the server's level and nobody else can use it.

- **Extra boosts:** the boost purchase in the client buys more boosts at $0.00, up to 100 on top of the 2 from Nitro. They live on the Nitro subscription, or on a boost-only subscription for people without Nitro.
- **Levels:** level 1 needs 2 boosts, level 2 needs 7 and level 3 needs 14. Each level unlocks the features in `src/util/util/GuildBoostTiers.ts`: animated icons, invite splashes, banners, role icons, better audio, larger uploads, a vanity URL and more emoji, sticker and soundboard slots. The server's emoji and sticker limits follow the level, starting at 50 emoji and 5 stickers.
- **Perks:** Server Theme, Server Tags, the tag badge packs and Enhanced Role Styles stay free for every server, so they cost 0 boosts and do not count as spent.
- **Moving boosts:** a boost can be moved to another server or removed. Either way it can't be moved again for 7 days.
- **Booster role:** the first boost creates the managed Server Booster role, in Discord's booster pink. Boosters get it, along with the boost gem next to their name, and lose it when they stop boosting.
- **Messages:** boosts post Discord's boost system messages in the server's system channel, including the level up ones, unless the server turned them off.
- **Badges:** boosters get Discord's booster badge on their profile. It levels up from 1 to 9 over 2 years of boosting, sped up by the same `defaults.user.premiumTenureScale` as Nitro tenure.

Boosts are stored in the `premium_guild_slots` table, one row per boost. When a subscription ends or loses boosts, its boosts are removed and the servers they were in drop a level if they no longer have enough. The migration that adds the table resets every server to 0 boosts, because older versions gave every server level 3.

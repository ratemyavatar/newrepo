# Profile badges

Profiles show Discord's badges, and the **Badges** item in the account popout opens Discord's own badge directory. The directory lists every badge you have, the ones you can still earn, each badge's tiers and your progress to the next one.

## Badges and tiers

| Badge          | Tiers                                                                                                   | Earned by                                                          |
| -------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Nitro          | Bronze, Silver, Gold, Platinum, Diamond, Emerald, Ruby, Opal at 1, 3, 6, 12, 24, 36, 60 and 72 months    | Months of Nitro, sped up by `defaults.user.premiumTenureScale`     |
| Server Booster | Level 1 to 9 at 0, 2, 3, 6, 9, 12, 15, 18 and 24 months                                                  | Months of boosting, sped up the same way                           |
| Account Age    | Seed, Sprout, Bud, Sapling, Blossom, Redwood, Sequoia, Bristlecone, Stromatolite, Primordial, one a year | Years since the account was made                                   |
| Game Time      | Casual to Eternal at 1, 5, 20, 75, 150, 300, 500, 1,000, 2,000 and 5,000 hours                           | Hours with a game shown as the Playing activity                    |
| Game Variety   | Sampler to Universalist at 2, 5, 10, 15, 20, 30, 40, 60, 80 and 100 games                                | Different games shown as the Playing activity                      |
| Streaming      | Newcomer to Phenomenon at 1, 5, 20, 75, 150, 300, 500, 1,000, 2,000 and 5,000 hours                      | Hours of Go Live that someone else watched                         |
| Quests         | One tier                                                                                                 | Claiming a Quest reward, see [quests.md](quests.md)                |

Staff badges and the badges staff give out from the admin panel are listed with the rest.

Game Time, Game Variety and Streaming only count while **Activity-based personalization** is on in Data & Privacy. It is on unless the person turns it off, as on Discord. A single play or stream session counts for at most 12 hours. The totals are kept in the `user_badge_stats` table.

## Rarity

Every badge and tier has one of Discord's rarity labels: Common, Rare, Epic or Mythic. The client shows the label next to Rare and above. Ten-tier badges are Common for tiers 1 to 3, Rare for 4 to 6, Epic for 7 to 9 and Mythic for tier 10. Nitro goes Common, Common, Rare, Rare, Epic, Epic, Mythic, Mythic. Server Booster is Common for levels 1 to 3, Rare for 4 to 6, Epic for 7 and 8 and Mythic for 9. Staff is Mythic. Discord does not publish its own rarity for each tier, so these follow how rare each tier is to reach.

## Icons

The tier icons are from [mezotv/discord-badges](https://github.com/mezotv/discord-badges) (MIT) and live in `assets/badge-icons`, served at `/badge-icons/<name>.png`.

## Hiding and ordering

**Customize Your Badges** hides badges and changes their order. The settings are stored by directory badge id, so a badge keeps its place when it moves up a tier. Staff badges always show first and can't be hidden.

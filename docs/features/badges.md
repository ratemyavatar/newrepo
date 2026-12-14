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
| Quests         | One tier                                                                                                 | Finishing a Quest, see [quests.md](quests.md)                      |

Staff badges and the badges staff give out from the admin panel are listed with the rest.

Game Time, Game Variety and Streaming only count while **Activity-based personalization** is on in Data & Privacy. It is on unless the person turns it off, as on Discord. A single play or stream session counts for at most 12 hours. The totals are kept in the `user_badge_stats` table.

## Custom badges paid in SOL

Anyone can buy their own badge from the **Custom Badge** tab in the Shop, next to Orbs Shop, or from **Buy a Custom Badge** in the account menu, above Switch Accounts. A badge costs $15. The window converts that to SOL at the live price and shows the amount and the Solana address with copy buttons. The buyer picks the badge text (up to 64 characters) and an image (PNG, JPG, GIF or WebP, up to 1 MB), pastes the transaction signature if they have it, and presses **I've Sent It**. Nothing is checked on the blockchain: the order waits for a person to confirm the payment.

When an order comes in, the official account sends the reviewer a DM with the buyer, the badge text and image, the amount, a Solscan link to the transaction (or to the address when no signature was given) and a link to the admin panel. The reviewer checks the payment and opens **Badge orders** in the admin panel, which needs `OPERATOR`. **Payment received, approve** makes the badge and puts it on the buyer's profile right away. **Reject** doesn't. Either way the buyer gets a DM from the official account, with the reviewer's note if they wrote one. The same window lists the buyer's orders and where each one stands. A buyer can have at most 3 orders waiting at once.

| Setting                         | Default                                        | What it does                                                         |
| ------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------- |
| `badgeStore.enabled`            | true                                           | Turns ordering on or off. Orders already made can still be reviewed. |
| `badgeStore.solAddress`         | `7WcsYahvsTVy7oQ4aYuuN8gxsgsbRhGpMoPT9o2FtYfq` | The address buyers pay.                                              |
| `badgeStore.priceUsd`          | `15`                                           | The price in US dollars. The window converts it to SOL at the live price. |
| `badgeStore.fixedPriceSol`     | `null`                                         | A price in SOL to charge instead of converting `priceUsd`. |
| `badgeStore.reviewerUsername`   | `t`                                            | Who gets the order DMs. Nobody gets one when no account has this username. |

Orders are kept in the `badge_orders` table. An approved badge is an ordinary profile badge, so staff can edit or remove it under Profile badges like any other.

## Rarity

Every badge and tier has one of Discord's rarity labels: Common, Rare, Epic or Mythic. The client shows the label next to Rare and above. Ten-tier badges are Common for tiers 1 to 3, Rare for 4 to 6, Epic for 7 to 9 and Mythic for tier 10. Nitro goes Common, Common, Rare, Rare, Epic, Epic, Mythic, Mythic. Server Booster is Common for levels 1 to 3, Rare for 4 to 6, Epic for 7 and 8 and Mythic for 9. Staff is Mythic. Discord does not publish its own rarity for each tier, so these follow how rare each tier is to reach.

## Icons

The tier icons are from [mezotv/discord-badges](https://github.com/mezotv/discord-badges) (MIT) and live in `assets/badge-icons`, served at `/badge-icons/<name>.png`.

## Hiding and ordering

**Customize Your Badges** hides badges and changes their order. The settings are stored by directory badge id, so a badge keeps its place when it moves up a tier. Staff badges always show first and can't be hidden.

### SOL price

The SOL price comes from CoinGecko. When CoinGecko doesn't answer, it comes from Coinbase, then from Kraken. The server keeps a price for a minute. When none of the three answer, it keeps using the last price it got. When it has never had a price, the window says the price couldn't be fetched, and no orders can be placed.

The amount is rounded up to 4 decimal places. An amount the window showed is accepted for 30 minutes. When an order comes in with an older amount, the server refuses it with the new amount, and the window reloads to show it. Each order records the SOL amount and the dollar price. The admin panel and the reviewer's DM show both.

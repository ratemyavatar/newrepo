# Nitro

Accounts start without Nitro. People get it through the client's own Nitro pages: Nitro Home, the plan picker and checkout all work as they do on Discord, but every plan costs $0.00 and no card is needed. Checkout uses a built-in payment method, so the purchase goes straight through.

- **Plans:** Nitro and Nitro Basic, monthly or yearly. Nitro Classic and the 3 and 6 month Nitro plans exist for older clients.
- **Renewal:** subscriptions renew on their own at the end of each period. Cancelling keeps Nitro until the period ends, and resubscribing before then keeps the streak.
- **Tenure badges:** they unlock faster than on Discord. One day of Nitro counts as `defaults.user.premiumTenureScale` days (12 by default), so a year of tenure takes a month. Bronze unlocks after about 3 days, Platinum after a month and Opal after 6 months. Nitro Basic shows the plain Nitro badge without tenure. The badges are the real Nitro badges from mezotv/discord-badges (MIT, `assets/badge-icons/LICENSE-discord-badges.txt`).
- **Server Boosts:** Nitro comes with 2 boosts. [boosting.md](boosting.md) covers them.

The subscription lives in the `premium_subscriptions` table. The migration that adds it also clears the Nitro that older versions gave every account by default.

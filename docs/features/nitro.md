# Nitro

Accounts start without Nitro. People get it through the client's own Nitro pages: Nitro Home, the plan picker and checkout all work as they do on Discord, but every plan costs $0.00 and no card is needed. Checkout uses a built-in payment method, so the purchase goes straight through.

- **Plans:** Nitro and Nitro Basic, monthly or yearly. Nitro Classic and the 3 and 6 month Nitro plans exist for older clients.
- **Renewal:** subscriptions renew on their own at the end of each period. Cancelling keeps Nitro until the period ends, and resubscribing before then keeps the streak.
- **Tenure badges:** they unlock faster than on Discord. One day of Nitro counts as `defaults.user.premiumTenureScale` days (12 by default), so a year of tenure takes a month. Bronze unlocks after about 3 days, Platinum after a month and Opal after 6 months. Nitro Basic shows the plain Nitro badge without tenure. The badges are the real Nitro badges from mezotv/discord-badges (MIT, `assets/badge-icons/LICENSE-discord-badges.txt`).
- **Server Boosts:** Nitro comes with 2 boosts. [boosting.md](boosting.md) covers them.
- **Transaction History:** User Settings > Billing lists every Nitro and Server Boost subscription and Nitro gift at $0.00, with revoked gifts marked canceled. Custom badges bought with SOL show at their dollar price: pending while they wait for review, paid once approved, canceled if rejected.

## Gifting

Nitro and Nitro Basic can be gifted for a month or a year, from the gift button in the message bar, the Nitro page or a friend's profile. The gift checkout is free like any other purchase.

- **Sending:** after buying, the client offers a gift link and a friend picker. Picking a friend sends the link to them in a DM from the buyer, with the gift message the buyer chose. Gifts can only be sent this way to friends; the link itself can be shared anywhere.
- **Links:** links look like `https://<host>/gift/<code>` and never expire. The chat shows them as Discord's gift card. Opening one shows who sent it and what it is, and Accept redeems it.
- **Redeeming:** redeeming starts Nitro for the plan's length or, when the account already has that tier or a higher one, adds the time to the current period. A gift can be redeemed once, and the buyer can claim their own gift too. Codes can also be typed into User Settings > Gift Inventory > Redeem Codes.
- **Gift Inventory:** "Gifts I Purchased" lists every gift nobody has claimed yet. Revoke kills a link without losing the gift, and Generate Link makes a new link for it.
- **Shop items:** the API also gifts Shop items by SKU, but every Shop item is included with Nitro, so the client doesn't offer a gift button for them.

Gifts live in the `gift_codes` table, one row per gift.

The subscription lives in the `premium_subscriptions` table. The migration that adds it also clears the Nitro that older versions gave every account by default.

# Handles

A handle is a username that someone owns. The handle you use is your username, and nobody else can take it while you own it, even when you're not using it. Handles can be claimed for free, bought and sold for crypto, swapped and switched between.

Everything happens in **User Settings > Handles**, which replaces Discord's Connections page. The page keeps the Connections layout, with crypto wallets in place of connected accounts. Because there are no account connections, a server's **Integrations** settings only show the Twitch and YouTube rows when the server already has one of those integrations.

## Wallets

The row of coins under **Add a wallet** shows the coins' own logos: Bitcoin, Ethereum, Solana, Litecoin, Dogecoin, XRP, TRON and BNB. Pick one and paste your address. The address is checked against that coin's address format. One wallet per coin. Removing a wallet takes the handles you sell in that coin off the market.

Wallets only say where buyers should send the payment. The server never holds or moves crypto.

## Claiming

Search for a handle under **Claim or buy a handle**. A handle can be claimed when:

- nobody owns it,
- nobody else uses it as their username,
- it isn't reserved, and
- it's at least `handles.minClaimLength` characters long.

Handles follow the username rules: 2 to 32 lowercase letters, numbers, underscores and periods, without two periods in a row. Each account can claim `handles.maxClaimed` handles. Bought, swapped and given handles don't count toward that.

You can claim your current username to own it.

## Switching

**Use as Username** makes a handle your username straight away. The username you had before is kept, and **Use @name** at the top of Your handles switches back to it. When you lose the handle you're using, you go back to that username. That happens when you sell it, swap it away, release it or staff take it. If someone else has taken your old username by then, you get a free variant of it.

## Selling and buying

**Sell** lists a handle for a price in one of the coins you have a wallet for. The window shows the price in US dollars at today's rate. Listed handles show under **For sale** for everyone.

The buyer presses **Buy**. The window shows the exact amount and the seller's address with copy buttons. The buyer sends the payment from their own wallet, optionally pastes the transaction ID, and presses **I've Sent It**. That creates an offer, and the official account DMs the seller with a link to the transaction on the coin's block explorer.

The seller checks the payment arrived. **Payment Received** moves the handle to the buyer and takes it off the market. Any other offers on the handle stop. **Decline** refuses the offer. The official account tells the buyer either way. Buyers can cancel an offer that hasn't been answered.

Payments go straight from buyer to seller, so nothing stops a seller from keeping a payment and declining. The Buy window says to only buy from people you trust. Each buyer can have `handles.maxPendingTrades` offers waiting at once, and one per handle.

## Swapping

**Offer a Swap** offers one of your handles for someone else's, whether theirs is for sale or not. When the owner accepts, the two handles change owners. If either of you was using the handle you gave away, your username becomes the handle you got.

## Releasing

The X on a handle releases it. Anyone can claim it afterwards.

## Admin panel

The **Handles** page in the admin panel needs `OPERATOR`. It lists every handle with its owner, how they got it and its price. It also shows the latest trades with links to their transactions. **Take back** frees a handle. **Give a handle** gives one to an account, moving it from its owner if someone has it. The owner is told by the official account.

## Settings

| Setting                     | Default                                            | What it does                                                         |
| --------------------------- | -------------------------------------------------- | -------------------------------------------------------------------- |
| `handles.enabled`           | true                                               | Turns claiming, wallets and trading on or off.                       |
| `handles.maxClaimed`        | `3`                                                | How many handles one account can claim for free.                     |
| `handles.minClaimLength`    | `3`                                                | Shorter handles can't be claimed, only given by staff.               |
| `handles.maxPendingTrades`  | `5`                                                | How many offers one account can have waiting at once.                |
| `handles.reserved`          | `admin`, `staff`, `support`, `official`, and others | Handles nobody can claim. The username blacklist applies as well.   |

## API

| Route                                                  | What it does                                                                  |
| ------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `GET /users/@me/handles`                               | Your wallets, handles, offers, the coins and their USD rates.                 |
| `POST /users/@me/handles` `{ name }`                   | Claim a handle.                                                               |
| `PUT /users/@me/handles/active` `{ name }`             | Use a handle as your username, or `null` to go back to your old one.          |
| `DELETE /users/@me/handles/:name`                      | Release a handle.                                                             |
| `PUT /users/@me/handles/:name/listing` `{ price, currency }` | Sell a handle.                                                           |
| `DELETE /users/@me/handles/:name/listing`              | Stop selling it.                                                              |
| `GET /users/@me/wallets`                               | Your wallets and the coins you can add.                                       |
| `PUT /users/@me/wallets/:currency` `{ address }`       | Add or change a wallet.                                                       |
| `DELETE /users/@me/wallets/:currency`                  | Remove a wallet.                                                              |
| `GET /handles?q=`                                      | Handles for sale.                                                             |
| `GET /handles/:name`                                   | Whether a handle can be claimed, who owns it and its price.                   |
| `GET /handles/:name/seller`                            | The price and the seller's address for a handle that's for sale.              |
| `POST /handles/:name/purchase` `{ tx_hash? }`          | Tell the seller you paid.                                                     |
| `POST /handles/:name/swap` `{ offer }`                 | Offer one of your handles for this one.                                       |
| `POST /users/@me/handle-trades/:id` `{ action }`       | `accept` or `decline` an offer for your handle, or `cancel` your own offer.   |
| `GET /admin/handles`, `POST /admin/handles/:name`      | The admin page: list handles, `take` one back, `give` one to a `user_id`.     |

USD rates come from CoinGecko and are kept for a minute. When CoinGecko doesn't answer, the last rates are used, and prices show without a dollar amount until the first rates come in.

Handles are kept in the `handles` table, wallets in `crypto_wallets` and offers in `handle_trades`. The username to go back to is `users.base_username`.

The coin logos are in `assets/public/crypto` and are served at `/assets/crypto/<coin>.svg`.

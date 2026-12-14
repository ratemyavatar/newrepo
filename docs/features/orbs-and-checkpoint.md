# Orb challenges and Checkpoint

Both appear in the native account popout (click your avatar in the bottom left), next to Edit Profile, the status picker and Badges.

## Experiments

These are on by default in `src/util/util/ApexExperiments.ts`:

| Experiment                   | What it turns on                                    |
| ---------------------------- | --------------------------------------------------- |
| `2026-07-orbchievements`     | The Orbs row in the popout and the challenge wallet |
| `2026-09-build-a-bear`       | The Checkpoint card in the popout                   |
| `2026-09-build-a-bear-cards` | The Checkpoint stat cards                           |
| `2026-11-checkpoint-intro`   | The Checkpoint intro screens                        |

## Orb challenges

The Orbs row shows the balance from `GET /users/@me/virtual-currency/balance`. Clicking it opens the wallet, which lists the challenges below. A challenge can be claimed once its condition is met. Its Orbs are added to the balance next to the Orbs from quests.

| Identifier          | Condition                          | Orbs |
| ------------------- | ---------------------------------- | ---- |
| `first_quest`       | Claim a quest reward               | 100  |
| `first_friend`      | Have one friend                    | 50   |
| `join_servers`      | Be in 3 servers                    | 50   |
| `boost_server`      | Boost a server                     | 100  |
| `avatar_decoration` | Wear an avatar decoration          | 50   |

Claims are stored in `account_preferences.orb_achievements`.

| Endpoint                                                | Purpose                                                       |
| ------------------------------------------------------- | ------------------------------------------------------------- |
| `GET /users/@me/achievements/list`                      | Challenges with their status, multiplier and unclaimed flag    |
| `GET /users/@me/achievements/unread-state`              | Whether there is an unclaimed challenge                       |
| `POST /users/@me/achievements/unread-ack`               | Marks the wallet as seen                                      |
| `POST /users/@me/achievements/:achievement_id/claim`    | Claims a completed challenge and sends a balance update event |

Status values: 0 none, 1 in progress, 2 completed, 3 claimed, 4 ineligible, 5 eligible.

## Checkpoint

The Checkpoint card opens the year in review for the current year.

| Endpoint                   | Purpose                                                    |
| -------------------------- | ---------------------------------------------------------- |
| `GET /checkpoint`          | Stats for the year, global stats and the saved character   |
| `POST /checkpoint/complete` | Saves the character built at the end (flat trait map, max 8 KiB) |
| `DELETE /checkpoint/reset` | Clears the saved character                                 |

Where the numbers come from:

- Messages sent this year, and a percentile against everyone else on the instance.
- Top servers, ranked by the number of days with a message in them.
- Top DM partners, which also picks the sidekick.
- Top emojis, read from up to 5000 of the year's messages.
- Games and play time from the badge stats (see [badges.md](badges.md)), matched to applications by name.
- Global stats: the busiest hour, the biggest servers and the most used emojis on the instance.

Voice minutes are always 0, because voice time is not recorded.

The character is stored in `account_preferences.checkpoint_character`.

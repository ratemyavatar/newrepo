# Documentation

## Running an instance

| Page                                                      | Covers                                                                                                                                   |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [setup.md](self-hosting/setup.md)                         | Start here. Docker Compose install, environment variables, the operator account, proxies, backups, updates, optional content and SQLite. |
| [native.md](self-hosting/native.md)                       | Running under systemd without Docker.                                                                                                    |
| [external-services.md](self-hosting/external-services.md) | Every outside service the instance contacts, and the proxy that hides its address.                                                       |
| [change-url.md](self-hosting/change-url.md)               | Moving an instance to a new address.                                                                                                     |
| [workers.md](self-hosting/workers.md)                     | Running the instance on Cloudflare Workers.                                                                                              |
| [limits.md](security/limits.md)                           | Upload, storage, fetch and image decoding limits.                                                                                        |

## Features

| Page                                              | Covers                                                                                           |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| [admin.md](features/admin.md)                     | The admin dashboard at `/admin`.                                                                 |
| [signup.md](features/signup.md)                   | Registration, Cap verification and email.                                                        |
| [invites.md](features/invites.md)                 | Invite-only registration, instance invites and invite trees.                                     |
| [automod.md](features/automod.md)                 | Instance moderation, word lists, account approval, spam and raid protection, and server AutoMod. |
| [announcements.md](features/announcements.md)     | Announcements from the official account.                                                         |
| [discovery.md](features/discovery.md)             | The Discover page, search and ranking.                                                           |
| [notifications.md](features/notifications.md)     | Notification settings, read states and Web Push.                                                 |
| [link-embeds.md](features/link-embeds.md)         | Link previews and embedded media.                                                                |
| [activities.md](features/activities.md)           | Embedded activities.                                                                             |
| [profile-widgets.md](features/profile-widgets.md) | Application profile widgets.                                                                     |
| [avatar-shape.md](features/avatar-shape.md)       | Avatar corner radius, from a circle to a square.                                                 |
| [shop.md](features/shop.md)                       | The Shop home, product and collection endpoints.                                                 |
| [boosting.md](features/boosting.md)               | Server Boosts, levels, the booster role and booster badges.                                      |
| [quests.md](features/quests.md)                   | Quests made in the admin panel, their rewards and Orbs.                                          |
| [badges.md](features/badges.md)                   | Profile badges, the badge directory, tiers, rarity and custom badges paid in SOL.                 |
| [handles.md](features/handles.md)                 | Handles: crypto wallets, then claiming, buying, selling, swapping and switching usernames.        |
| [orbs-and-checkpoint.md](features/orbs-and-checkpoint.md) | Orb challenges in the wallet and the Checkpoint year in review.                           |
| [homepage.md](features/homepage.md)               | The instance homepage and the loading screen.                                                    |
| [phones.md](features/phones.md)                   | The client on phones, installing it to the home screen, and Discord's Android app.               |

## Development

Read [CONTRIBUTING.MD](../CONTRIBUTING.MD) first.

| Page                                                         | Covers                                                                     |
| ------------------------------------------------------------ | -------------------------------------------------------------------------- |
| [client-patches.md](development/client-patches.md)           | How the Discord client is patched, built and checked.                      |
| [parity.md](development/parity.md)                           | Every Discord feature and its state here.                                  |
| [work-backlog.md](development/work-backlog.md)               | The task queue.                                                            |
| [security.md](development/security.md)                       | The October 2026 security review and how to rerun its checks.              |
| [runtime-internals.md](development/runtime-internals.md)     | Event transport, shutdown and JSON worker limits.                          |
| [android-client.md](development/android-client.md)           | Discord's Android app and the mobile bundle that points it at an instance. |
| [native-ui.md](development/native-ui.md)                     | Shared native UI adapters for plugins.                                     |
| [dialog-dismissal.md](development/dialog-dismissal.md)       | How owned dialogs and the developer portal dismiss.                        |
| [admin-api-coverage.md](development/admin-api-coverage.md)   | Which API operations the admin dashboard covers.                           |

# Quests

Quests use Discord's own Quest UI: the Quests page under Direct Messages, the Quest bar above the account panel and the Orbs balance at the top of the Quests page. Staff with the Operator right make them in the admin panel under **Customization → Quests**.

## Making a Quest

The editor has the same sections as Discord's Quest preview tool:

- **Messages:** the Quest name, the game title and the publisher, plus when the Quest starts and ends, and its two gradient colors.
- **Task:** watch a video, or play an activity for a number of minutes. A video task takes an MP4 or WebM upload and a title. When an MP4 is uploaded, the task length is capped at the video's length, so a Quest can't ask for more watching than the video has. An activity task takes the application id that has to be played.
- **Reward:** an item from the Shop, picked by its SKU, or an amount of Orbs.
- **Assets:** the hero image, the Quest bar hero, the game tile and the logotype. Images can be PNG, JPEG, WebP or GIF. Each file can be up to 7 MB.
- **Button:** the text and link of the button shown after the Quest is claimed. The link defaults to the Quests page.
- **Published:** only published Quests reach people, and only between their start and end times.

**Preview in app** opens the Quest in the client at `/quest-preview/<id>`, including drafts and Quests that have not started yet. The Quest list shows how many people accepted and claimed each Quest.

Uploaded files are stored on the CDN under `app-assets/<quest id>/`. The CDN answers byte-range requests, which browsers need to stream and seek videos. Deleting a Quest that nobody claimed removes it along with its files. A Quest that someone already claimed is unpublished and hidden from the list instead, so it stays in people's Claimed Quests and their Orbs stay counted.

## Progress and rewards

- **Watching:** the client reports how far into the video someone is. Each report can only move progress forward by the time that passed since the previous one, plus 15 seconds.
- **Playing:** the client sends a heartbeat while the activity runs. Each heartbeat adds at most 2 minutes, and only for the application the Quest names.
- **Claiming:** a completed Quest can be claimed once. A Shop item is added to the person's collectibles as if they had bought it. Orbs are added to their balance, which is the sum of every Orbs reward they claimed.
- **Badge:** finishing a Quest gives the Completed a Quest badge, whether or not the reward was claimed yet.

The server sends `QUESTS_USER_STATUS_UPDATE` and `VIRTUAL_CURRENCY_BALANCE_UPDATE` over the gateway, so open clients update without reloading.

Quests are stored in the `quests` table. Each person's progress is a row in `quest_user_statuses`.

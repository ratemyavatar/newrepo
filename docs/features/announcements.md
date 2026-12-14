# Announcements

Operators send a DM from the instance's official account on the Announcements page of the admin dashboard. The audience is everyone, staff, or 1 to 100 selected local human accounts, which lets you test delivery on disposable accounts.

Attachments can add up to 10 MiB in total.

## Delivery

Every 5 seconds a worker sends up to 16 due deliveries, 4 at a time. Errors are retried with a growing delay, and the recipient is marked failed after 10 attempts.

Deleting an announcement cancels its queued deliveries, removes the messages already delivered and deletes its stored files.

## Stored attachments

| Variable | Default | Holds |
| --- | --- | --- |
| `ANNOUNCEMENT_SPOOL_DIR` | `.announcement-spool` next to `CONFIG_PATH` | The attachments of each announcement until every recipient has them. |

The server creates the directory with mode 700 and its files with mode 600, and refuses looser permissions or a symlink. Docker keeps it in the `state` volume.

Back up and restore the database and this directory together, as [setup.md](../self-hosting/setup.md#data-and-backups) describes. Don't delete the spool file of an announcement that still has queued recipients, because the server then marks those deliveries as failed.

## Kick and ban notices

When a server moderator or staff member kicks someone from a server, or bans them, the official account DMs them Discord's system notification card: "You have been kicked from" or "You have been banned from" the server, with the audit log reason when one was given. Bots and system accounts get no notice, and leaving a server yourself sends none.

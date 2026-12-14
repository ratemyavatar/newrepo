# Avatar shape

The API keeps an avatar corner radius per account, from Discord's circle to a square. The client is stock Discord and draws every avatar as a circle, so the value only matters to API clients that read it.

## What the server stores

`users.avatar_corner_radius` is an integer from 0 to 50, a percentage of the avatar's width. 50 is a circle, 0 is a square and `null` means the default circle. `PATCH /users/@me` takes `avatar_corner_radius`, and anything that isn't a whole number from 0 to 50 or `null` fails with a `400` and the field error `AVATAR_CORNER_RADIUS_INVALID`. The client saves 50 as `null`.

Every public user object carries the field when it is set: message authors, members, presences and READY, profiles, DM recipients, voice states and relationship users. Public objects leave it out when it is `null`. The owner's own user object always has it, `null` included. `GUILD_MEMBER_UPDATE` and `PRESENCE_UPDATE` after a profile change send `null` explicitly so clients drop a cleared shape.

The migrations `1793528461307-AvatarCornerRadius` add the nullable column to Postgres and SQLite.

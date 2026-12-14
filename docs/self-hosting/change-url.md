# Change your instance's URL

## Steps

1. Point the new domain at the server with a certificate.
2. Set `general.serverName`, `api.endpointPublic`, `cdn.endpointPublic` and `gateway.endpointPublic` to the new address, in `config.json` or on the Site settings page of the admin dashboard.
3. Restart the server.

Keep `jwt.key`, or everyone has to sign in again. Bookmarks and invite links keep the old domain, so redirect it to the new one if you can.

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

test("an accepted friend request posts its note in the new DM", { timeout: 90_000 }, async () => {
    if (process.env.FRIEND_NOTE_TEST_CHILD !== "1") {
        const directory = mkdtempSync(path.join(tmpdir(), "meowcord-friend-note-test-"));
        try {
            writeFileSync(
                path.join(directory, "config.json"),
                JSON.stringify({
                    general: { serverName: "http://localhost:3001" },
                    api: { endpointPublic: "http://localhost:3001/api/v9" },
                    cdn: { endpointPublic: "http://localhost:3001", endpointPrivate: "http://localhost:3001" },
                    gateway: { endpointPublic: "ws://localhost:3001" },
                }),
            );
            const result = spawnSync(process.execPath, ["test", __filename], {
                env: {
                    ...process.env,
                    FRIEND_NOTE_TEST_CHILD: "1",
                    APPLY_DB_MIGRATIONS: "true",
                    DB_LOGGING: "",
                    DATABASE: `sqlite:${path.join(directory, "database.sqlite")}`,
                    DB_SYNC: "",
                    CONFIG_PATH: path.join(directory, "config.json"),
                },
                encoding: "utf8",
                timeout: 85_000,
            });
            assert.equal(result.status, 0, result.stdout + result.stderr);
        } finally {
            rmSync(directory, { recursive: true, force: true });
        }
        return;
    }
    const { initDatabase, closeDatabase } = require("../../dist/database");
    const { User, Channel, Message, Recipient } = require("../../dist/database/entities");
    const { Config } = require("../../dist/util/util/Config.js");
    const relationships = require("../../dist/api/routes/users/@me/relationships.js").default;
    const handler = (method, path) => relationships.stack.find((l) => l.route?.path === path && l.route.methods[method]).route.stack.at(-1).handle;
    const call = async (method, path, req) => {
        let status;
        await handler(method, path)({ rights: { has: () => true }, user_bot: false, params: {}, ...req }, { sendStatus: (code) => (status = code) });
        return status;
    };
    try {
        await initDatabase();
        await Config.init();
        const sender = await User.register({ username: "note_sender", password: "friend-note-test-only" });
        const accepter = await User.register({ username: "note_accepter", password: "friend-note-test-only" });
        const quiet = await User.register({ username: "note_quiet", password: "friend-note-test-only" });

        assert.equal(await call("post", "/", { user_id: sender.id, user: sender, body: { username: "note_accepter", discriminator: null, note: "we met at the meetup" } }), 204);
        assert.equal(await call("put", "/:user_id", { user_id: accepter.id, user: accepter, params: { user_id: sender.id }, body: {} }), 204);

        const shared = (await Recipient.find({ where: { user_id: sender.id } })).map((r) => r.channel_id);
        const dm = (await Recipient.find({ where: { user_id: accepter.id } })).find((r) => shared.includes(r.channel_id));
        assert.ok(dm, "the two users share a DM");
        assert.equal((await Channel.findOneOrFail({ where: { id: dm.channel_id } })).type, 1);
        const messages = await Message.find({ where: { channel_id: dm.channel_id } });
        assert.equal(messages.length, 1);
        assert.equal(messages[0].author_id, sender.id);
        assert.equal(messages[0].content, "we met at the meetup");

        assert.equal(await call("post", "/", { user_id: sender.id, user: sender, body: { username: "note_quiet", discriminator: null } }), 204);
        assert.equal(await call("put", "/:user_id", { user_id: quiet.id, user: quiet, params: { user_id: sender.id }, body: {} }), 204);
        const quietShared = (await Recipient.find({ where: { user_id: quiet.id } })).map((r) => r.channel_id);
        assert.equal(quietShared.length, 0);
    } finally {
        await closeDatabase();
    }
});

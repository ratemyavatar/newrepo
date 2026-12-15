const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

test("group DMs can start with only their owner and 1:1 DMs are reused", { timeout: 90_000 }, async () => {
    if (process.env.GROUP_DM_TEST_CHILD !== "1") {
        const directory = mkdtempSync(path.join(tmpdir(), "meowcord-group-dm-test-"));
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
                    GROUP_DM_TEST_CHILD: "1",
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
    const { User, Channel, Recipient } = require("../../dist/database/entities");
    const { Config } = require("../../dist/util/util/Config.js");
    try {
        await initDatabase();
        await Config.init();
        const owner = await User.register({ username: "gdm_owner", password: "group-dm-test-only" });
        const pal = await User.register({ username: "gdm_pal", password: "group-dm-test-only" });
        const third = await User.register({ username: "gdm_third", password: "group-dm-test-only" });

        const solo = await Channel.createDMChannel([], owner.id);
        assert.equal(solo.type, 3);
        assert.equal(solo.owner_id, owner.id);
        assert.deepEqual(solo.recipients, []);

        const dm = await Channel.createDMChannel([pal.id], owner.id);
        assert.equal(dm.type, 1);
        assert.notEqual(dm.id, solo.id);
        assert.equal((await Channel.createDMChannel([pal.id], owner.id)).id, dm.id);

        const group = await Channel.createDMChannel([pal.id, third.id], owner.id);
        assert.equal(group.type, 3);
        assert.notEqual((await Channel.createDMChannel([pal.id, third.id], owner.id)).id, group.id);

        assert.equal(await Recipient.count({ where: { channel_id: solo.id } }), 1);
    } finally {
        await closeDatabase();
    }
});

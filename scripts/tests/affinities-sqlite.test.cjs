const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

test("affinities rank recent DM partners and billing history lists receipts", { timeout: 90_000 }, async () => {
    if (process.env.AFFINITIES_TEST_CHILD !== "1") {
        const directory = mkdtempSync(path.join(tmpdir(), "meowcord-affinities-test-"));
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
                    AFFINITIES_TEST_CHILD: "1",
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
    const { User, Channel, Message, Relationship, BadgeOrder } = require("../../dist/database/entities");
    const { Config } = require("../../dist/util/util/Config.js");
    const affinities = require("../../dist/api/util/utility/affinities.js");
    const { Snowflake } = require("../../dist/util/util/Snowflake.js");
    const history = require("../../dist/api/routes/users/@me/billing/history.js").default;
    try {
        await initDatabase();
        await Config.init();
        const me = await User.register({ username: "aff_me", password: "affinity-test-only" });
        const chatty = await User.register({ username: "aff_chatty", password: "affinity-test-only" });
        const quiet = await User.register({ username: "aff_quiet", password: "affinity-test-only" });
        const friend = await User.register({ username: "aff_friend", password: "affinity-test-only" });
        await Relationship.create({ from_id: me.id, to_id: friend.id, type: 1, nickname: null }).save();
        const say = async (channel, author, count, when = new Date()) => {
            for (let i = 0; i < count; i++)
                await Message.create({
                    id: Snowflake.generate(),
                    channel_id: channel.id,
                    author_id: author,
                    content: "hi",
                    timestamp: when,
                    type: 0,
                    flags: 0,
                    mention_everyone: false,
                    pinned: false,
                    tts: false,
                    embeds: [],
                    attachments: [],
                    reactions: [],
                    sticker_items: [],
                    components: [],
                }).save();
        };
        const dmChatty = await Channel.createDMChannel([chatty.id], me.id);
        const dmQuiet = await Channel.createDMChannel([quiet.id], me.id);
        await say(dmChatty, chatty.id, 5);
        await say(dmQuiet, quiet.id, 1);
        await say(dmQuiet, quiet.id, 20, new Date(Date.now() - 60 * 24 * 60 * 60 * 1000));

        const v2 = await affinities.userAffinitiesV2(me.id);
        assert.deepEqual(
            v2.map((a) => [a.other_user_id, a.dm_rank, a.is_friend]),
            [
                [chatty.id, 1, false],
                [quiet.id, 2, false],
                [friend.id, 3, true],
            ],
        );
        assert.equal(v2[0].dm_probability, 1);
        assert.equal(v2[1].dm_probability, 0.2);
        const v1 = await affinities.userAffinitiesV1(me.id);
        assert.deepEqual(
            v1.map((a) => a.affinity),
            [5, 1, 1],
        );

        await BadgeOrder.create({
            id: Snowflake.generate(),
            user_id: me.id,
            description: "Early",
            icon: "x",
            amount_sol: "0.3",
            amount_usd: "15.00",
            address: "a",
            tx_signature: null,
            status: "approved",
            created_at: new Date(),
            reviewed_at: null,
            reviewed_by: null,
            badge_id: null,
        }).save();
        const layer = history.stack.find((l) => l.route?.methods?.get).route.stack.at(-1).handle;
        let body;
        await layer({ user_id: me.id, query: { limit: "30" } }, { json: (value) => (body = value) });
        assert.equal(body.receipts.length, 1);
        assert.equal(body.receipts[0].total, 1500);
        assert.equal(body.receipts[0].status, 2);
        assert.equal(body.receipts[0].icon, 3);
        assert.match(body.receipts[0].description, /Custom badge: Early \(0\.3 SOL\)/);
        assert.equal(body.cursor, null);
    } finally {
        await closeDatabase();
    }
});

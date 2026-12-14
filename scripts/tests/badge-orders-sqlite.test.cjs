const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAALUlEQVR4nO3OIQEAAAwCMPrneT8eAzMxv/TSpQgICAgICAgICAgICAgICKwDDxBdyJdXyn87AAAAAElFTkSuQmCC";
const SIGNATURE = "5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW";

test("custom badge orders notify the reviewer and give the badge only once approved", { timeout: 90_000 }, async () => {
    if (process.env.BADGE_ORDERS_TEST_CHILD !== "1") {
        const directory = mkdtempSync(path.join(tmpdir(), "meowcord-badge-orders-test-"));
        try {
            writeFileSync(
                path.join(directory, "config.json"),
                JSON.stringify({
                    general: { serverName: "http://localhost:3001" },
                    api: { endpointPublic: "http://localhost:3001/api/v9" },
                    cdn: { endpointPublic: "http://localhost:3001", endpointPrivate: "http://localhost:3001" },
                    gateway: { endpointPublic: "ws://localhost:3001" },
                    badgeStore: { reviewerUsername: "badge_reviewer", priceSol: "0.25" },
                }),
            );
            const result = spawnSync(process.execPath, ["test", __filename], {
                env: {
                    ...process.env,
                    BADGE_ORDERS_TEST_CHILD: "1",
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
    const { User, BadgeOrder, Badge, Message } = require("../../dist/database/entities");
    const { Config } = require("../../dist/util/util/Config.js");
    const cdn = require("../../dist/util/util/cdn.js");
    const uploads = [];
    cdn.handleFile = async (where, body) => {
        if (!body?.startsWith("data:")) return undefined;
        uploads.push(where);
        return "0123456789abcdef0123456789abcdef";
    };
    const store = require("../../dist/api/util/utility/badgeStore.js");
    try {
        await initDatabase();
        await Config.init();
        const buyer = await User.register({ username: "badge_buyer", password: "badge-test-only" });
        const reviewer = await User.register({ username: "badge_reviewer", password: "badge-test-only" });

        assert.deepEqual(store.badgeStoreInfo(), { enabled: true, address: "7WcsYahvsTVy7oQ4aYuuN8gxsgsbRhGpMoPT9o2FtYfq", amount_sol: "0.25", currency: "SOL" });
        await assert.rejects(store.createBadgeOrder(buyer.id, { description: " ", icon_data: PNG }, "https://chat.example"), /description/);
        await assert.rejects(store.createBadgeOrder(buyer.id, { description: "Hi", icon_data: "nope" }, "https://chat.example"), /icon_data/);
        await assert.rejects(store.createBadgeOrder(buyer.id, { description: "Hi", icon_data: PNG, tx_signature: "not a signature" }, "https://chat.example"), /tx_signature/);

        const order = await store.createBadgeOrder(buyer.id, { description: "  Early   Supporter ", icon_data: PNG, tx_signature: SIGNATURE }, "https://chat.example");
        assert.equal(order.description, "Early Supporter");
        assert.equal(order.status, "pending");
        assert.equal(order.amount_sol, "0.25");
        assert.equal(order.tx_signature, SIGNATURE);
        assert.equal(order.icon, "0123456789abcdef0123456789abcdef");
        assert.deepEqual(uploads, ["/badge-icons"]);

        const notice = await Message.findOneOrFail({ where: { content: require("typeorm").Like("%New custom badge order%") } });
        assert.match(notice.content, /0\.25 SOL/);
        assert.match(notice.content, new RegExp(`solscan\\.io/tx/${SIGNATURE}`));
        assert.match(notice.content, /https:\/\/chat\.example\/admin\/#\/badge-orders/);
        const channelUsers = await require("../../dist/database/entities").Recipient.find({ where: { channel_id: notice.channel_id } });
        assert.ok(channelUsers.some((r) => r.user_id === reviewer.id));

        assert.deepEqual((await User.findOneByOrFail({ id: buyer.id })).badge_ids ?? [], []);
        const approved = await store.reviewBadgeOrder(order.id, reviewer.id, "approve", "enjoy");
        assert.equal(approved.status, "approved");
        assert.equal(approved.reviewed_by, reviewer.id);
        const badge = await Badge.findOneByOrFail({ id: approved.badge_id });
        assert.equal(badge.description, "Early Supporter");
        assert.equal(badge.icon, order.icon);
        assert.deepEqual((await User.findOneByOrFail({ id: buyer.id })).badge_ids, [badge.id]);
        await assert.rejects(store.reviewBadgeOrder(order.id, reviewer.id, "approve"), /already approved/);

        const second = await store.createBadgeOrder(buyer.id, { description: "Second", icon_data: PNG }, "https://chat.example");
        const rejected = await store.reviewBadgeOrder(second.id, reviewer.id, "reject");
        assert.equal(rejected.status, "rejected");
        assert.equal(rejected.badge_id, null);
        assert.equal((await User.findOneByOrFail({ id: buyer.id })).badge_ids.length, 1);

        for (const name of ["a", "b", "c"]) await store.createBadgeOrder(buyer.id, { description: name, icon_data: PNG }, "https://chat.example");
        await assert.rejects(store.createBadgeOrder(buyer.id, { description: "d", icon_data: PNG }, "https://chat.example"), /waiting for review/);
        assert.equal(await BadgeOrder.count({ where: { user_id: buyer.id } }), 5);

        const [described] = await store.describeBadgeOrders([approved]);
        assert.equal(described.user.username, "badge_buyer");
        assert.equal(described.reviewed_by.username, "badge_reviewer");
    } finally {
        await closeDatabase();
    }
});

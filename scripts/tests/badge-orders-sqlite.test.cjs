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
                    badgeStore: { reviewerUsername: "badge_reviewer", priceUsd: "15" },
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
    let solRate = 50;
    const realFetch = global.fetch;
    global.fetch = async (url) => {
        if (solRate === null) throw new Error("offline");
        if (!String(url).includes("coingecko")) return new Response("{}", { status: 500 });
        return Response.json({ solana: { usd: solRate } });
    };
    const store = require("../../dist/api/util/utility/badgeStore.js");
    const solPrice = require("../../dist/api/util/utility/solPrice.js");
    solPrice.resetSolPrice();
    try {
        await initDatabase();
        await Config.init();
        const buyer = await User.register({ username: "badge_buyer", password: "badge-test-only" });
        const reviewer = await User.register({ username: "badge_reviewer", password: "badge-test-only" });

        assert.deepEqual(await store.badgeStoreInfo(), {
            enabled: true,
            address: "7WcsYahvsTVy7oQ4aYuuN8gxsgsbRhGpMoPT9o2FtYfq",
            amount_sol: "0.3",
            amount_usd: "15.00",
            sol_usd: "50.00",
            currency: "SOL",
        });
        await assert.rejects(
            store.createBadgeOrder(buyer.id, { description: "Hi", icon_data: PNG, amount_sol: "0.01" }, "https://chat.example"),
            (err) => err.code === 409 && /now costs 0\.3 SOL/.test(err.message),
        );
        await assert.rejects(store.createBadgeOrder(buyer.id, { description: " ", icon_data: PNG }, "https://chat.example"), /description/);
        await assert.rejects(store.createBadgeOrder(buyer.id, { description: "Hi", icon_data: "nope" }, "https://chat.example"), /icon_data/);
        await assert.rejects(store.createBadgeOrder(buyer.id, { description: "Hi", icon_data: PNG, tx_signature: "not a signature" }, "https://chat.example"), /tx_signature/);

        const order = await store.createBadgeOrder(
            buyer.id,
            { description: "  Early   Supporter ", icon_data: PNG, tx_signature: SIGNATURE, amount_sol: "0.3" },
            "https://chat.example",
        );
        assert.equal(order.description, "Early Supporter");
        assert.equal(order.status, "pending");
        assert.equal(order.amount_sol, "0.3");
        assert.equal(order.amount_usd, "15.00");
        assert.equal(order.tx_signature, SIGNATURE);
        assert.equal(order.icon, "0123456789abcdef0123456789abcdef");
        assert.deepEqual(uploads, ["/badge-icons"]);

        const notice = await Message.findOneOrFail({ where: { content: require("typeorm").Like("%New custom badge order%") } });
        assert.match(notice.content, /0\.3 SOL\*\* \(\$15\.00\)/);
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
        assert.equal(described.amount_usd, "15.00");

        solPrice.resetSolPrice();
        solRate = null;
        const offline = await store.badgeStoreInfo();
        assert.equal(offline.enabled, false);
        assert.equal(offline.amount_sol, null);
        assert.equal(offline.amount_usd, "15.00");
        await BadgeOrder.update({ user_id: buyer.id, status: "pending" }, { status: "rejected" });
        await assert.rejects(store.createBadgeOrder(buyer.id, { description: "e", icon_data: PNG }, "https://chat.example"), (err) => err.code === 503);

        Config.get().badgeStore.fixedPriceSol = "0.25";
        assert.deepEqual(await store.badgeStoreInfo(), {
            enabled: true,
            address: "7WcsYahvsTVy7oQ4aYuuN8gxsgsbRhGpMoPT9o2FtYfq",
            amount_sol: "0.25",
            amount_usd: null,
            sol_usd: null,
            currency: "SOL",
        });
        const fixedOrder = await store.createBadgeOrder(buyer.id, { description: "Fixed", icon_data: PNG, amount_sol: "9" }, "https://chat.example");
        assert.equal(fixedOrder.amount_sol, "0.25");
        assert.equal(fixedOrder.amount_usd, null);
    } finally {
        global.fetch = realFetch;
        await closeDatabase();
    }
});

test("sol quotes round up and fall back to the next price source", async () => {
    const solPrice = require("../../dist/api/util/utility/solPrice.js");
    assert.equal(solPrice.solForUsd(15, 50), "0.3");
    assert.equal(solPrice.solForUsd(15, 55.29), "0.2713");
    assert.equal(solPrice.solForUsd(15, 15), "1");
    solPrice.resetSolPrice();
    const seen = [];
    const fetcher = async (url) => {
        seen.push(new URL(url).hostname);
        if (url.includes("coingecko")) throw new Error("down");
        if (url.includes("coinbase")) return Response.json({ data: { amount: "60" } });
        return Response.json({});
    };
    assert.deepEqual(await solPrice.quoteSol(15, fetcher, 1_000), { amount_sol: "0.25", sol_usd: "60.00" });
    assert.deepEqual(seen, ["api.coingecko.com", "api.coinbase.com"]);
    assert.equal(solPrice.isRecentQuote("0.25", 1_000), true);
    assert.equal(await solPrice.solUsdRate(async () => assert.fail("cached"), 30_000), 60);
    assert.equal(await solPrice.solUsdRate(async () => new Response("", { status: 500 }), 120_000), 60);
    assert.equal(solPrice.isRecentQuote("0.25", 1_000 + 31 * 60_000), false);
    solPrice.resetSolPrice();
});

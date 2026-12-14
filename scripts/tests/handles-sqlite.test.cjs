const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const SOL_ADDRESS = "7WcsYahvsTVy7oQ4aYuuN8gxsgsbRhGpMoPT9o2FtYfq";
const ETH_ADDRESS = "0x52908400098527886E0F7030069857D2E4169EE7";
const SOL_TX = "5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW";

test("handles are claimed, switched, sold for crypto and swapped", { timeout: 90_000 }, async () => {
    if (process.env.HANDLES_TEST_CHILD !== "1") {
        const directory = mkdtempSync(path.join(tmpdir(), "meowcord-handles-test-"));
        try {
            writeFileSync(
                path.join(directory, "config.json"),
                JSON.stringify({
                    general: { serverName: "http://localhost:3001" },
                    api: { endpointPublic: "http://localhost:3001/api/v9" },
                    cdn: { endpointPublic: "http://localhost:3001", endpointPrivate: "http://localhost:3001" },
                    gateway: { endpointPublic: "ws://localhost:3001" },
                    handles: { maxClaimed: 2 },
                }),
            );
            const result = spawnSync(process.execPath, ["test", __filename], {
                env: {
                    ...process.env,
                    HANDLES_TEST_CHILD: "1",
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
    const { User, Handle, HandleTrade, CryptoWallet, Message } = require("../../dist/database/entities");
    const { Config } = require("../../dist/util/util/Config.js");
    const realFetch = global.fetch;
    global.fetch = async () => Response.json({ solana: { usd: 50 }, ethereum: { usd: 2000 } });
    const handles = require("../../dist/api/util/utility/handles.js");
    handles.resetHandleRates();
    const status = (code) => (err) => err.code === code;
    try {
        await initDatabase();
        await Config.init();
        const alice = await User.register({ username: "alice", password: "handles-test-only" });
        const bob = await User.register({ username: "bob", password: "handles-test-only" });
        const carol = await User.register({ username: "carol", password: "handles-test-only" });

        await assert.rejects(handles.claimHandle(alice.id, "Bad Name"), status(400));
        await assert.rejects(handles.claimHandle(alice.id, "admin"), status(403));
        await assert.rejects(handles.claimHandle(alice.id, "ab"), /shorter than 3/);
        await assert.rejects(handles.claimHandle(alice.id, "bob"), status(409));
        assert.equal((await handles.claimHandle(alice.id, "@Cool")).name, "cool");
        await assert.rejects(handles.claimHandle(bob.id, "cool"), status(409));
        await handles.claimHandle(alice.id, "alice");
        await assert.rejects(handles.claimHandle(alice.id, "third"), /up to 2/);
        assert.equal(await User.isUsernameTaken("cool", bob.id), true);
        assert.equal(await User.isUsernameTaken("cool", alice.id), false);
        assert.equal((await handles.lookupHandle("cool", bob.id)).status, "owned");
        assert.equal((await handles.lookupHandle("fresh", bob.id)).status, "available");
        assert.equal((await handles.lookupHandle("carol", bob.id)).status, "taken");

        await handles.useHandle(alice.id, "cool");
        let me = await User.findOneByOrFail({ id: alice.id });
        assert.equal(me.username, "cool");
        assert.equal(me.base_username, "alice");
        await handles.useHandle(alice.id, null);
        assert.equal((await User.findOneByOrFail({ id: alice.id })).username, "alice");
        await handles.useHandle(alice.id, "cool");

        await assert.rejects(handles.listHandle(alice.id, "cool", { price: "1.5", currency: "sol" }), /Add a Solana wallet/);
        await assert.rejects(handles.setWallet(alice.id, "sol", "0xnope"), /valid Solana address/);
        await assert.rejects(handles.setWallet(alice.id, "dog", SOL_ADDRESS), /currency must be one of/);
        await handles.setWallet(alice.id, "sol", SOL_ADDRESS);
        await handles.setWallet(alice.id, "eth", ETH_ADDRESS);
        await assert.rejects(handles.listHandle(alice.id, "cool", { price: "-1", currency: "sol" }), /positive amount/);
        await handles.listHandle(alice.id, "cool", { price: "1.50", currency: "sol" });
        const [listing] = await handles.listMarket({ q: "co" });
        assert.deepEqual([listing.name, listing.owner.username, listing.listing.price, listing.listing.currency, listing.listing.usd], ["cool", "cool", "1.5", "sol", "75.00"]);

        await assert.rejects(handles.purchaseHandle(alice.id, "cool", {}), /already own/);
        await assert.rejects(handles.purchaseHandle(bob.id, "cool", { tx_hash: "nope" }), /Solana transaction id/);
        const purchase = await handles.purchaseHandle(bob.id, "cool", { tx_hash: SOL_TX });
        assert.equal(purchase.address, SOL_ADDRESS);
        assert.equal(purchase.amount, "1.5");
        await assert.rejects(handles.purchaseHandle(bob.id, "cool", {}), /already have an offer/);
        const carolOffer = await handles.purchaseHandle(carol.id, "cool", {});
        const notice = await Message.findOneOrFail({ where: { content: require("typeorm").Like("%wants to buy your handle%") } });
        assert.match(notice.content, new RegExp(`solscan\\.io/tx/${SOL_TX}`));

        await assert.rejects(handles.respondToTrade(bob.id, purchase.id, "accept"), status(403));
        await handles.respondToTrade(alice.id, purchase.id, "accept");
        assert.equal((await Handle.findOneByOrFail({ name: "cool" })).owner_id, bob.id);
        assert.equal((await Handle.findOneByOrFail({ name: "cool" })).listed_at, null);
        me = await User.findOneByOrFail({ id: alice.id });
        assert.equal(me.username, "alice");
        assert.equal((await HandleTrade.findOneByOrFail({ id: carolOffer.id })).status, "expired");
        await assert.rejects(handles.respondToTrade(alice.id, purchase.id, "accept"), status(409));

        const overview = await handles.handlesOverview(bob.id);
        assert.deepEqual(
            overview.handles.map((h) => [h.name, h.source, h.active]),
            [["cool", "purchase", false]],
        );
        assert.equal(overview.outgoing[0].status, "completed");
        assert.equal(overview.outgoing[0].tx_url, `https://solscan.io/tx/${SOL_TX}`);
        await handles.useHandle(bob.id, "cool");
        assert.equal((await User.findOneByOrFail({ id: bob.id })).username, "cool");

        await handles.useHandle(alice.id, "alice");
        const swap = await handles.offerSwap(alice.id, "cool", { offer: "alice" });
        await assert.rejects(handles.offerSwap(alice.id, "cool", { offer: "bob" }), status(404));
        await handles.respondToTrade(bob.id, swap.id, "accept");
        assert.equal((await Handle.findOneByOrFail({ name: "cool" })).owner_id, alice.id);
        assert.equal((await Handle.findOneByOrFail({ name: "alice" })).owner_id, bob.id);
        assert.equal((await User.findOneByOrFail({ id: alice.id })).username, "cool");
        assert.equal((await User.findOneByOrFail({ id: bob.id })).username, "alice");

        const declined = await handles.offerSwap(carol.id, "cool", { offer: (await handles.claimHandle(carol.id, "carol")).name });
        await handles.respondToTrade(alice.id, declined.id, "decline");
        assert.equal((await HandleTrade.findOneByOrFail({ id: declined.id })).status, "declined");
        const cancelled = await handles.offerSwap(carol.id, "cool", { offer: "carol" });
        await assert.rejects(handles.respondToTrade(alice.id, cancelled.id, "cancel"), status(403));
        await handles.respondToTrade(carol.id, cancelled.id, "cancel");

        await handles.listHandle(alice.id, "cool", { price: "0.1", currency: "eth" });
        await handles.removeWallet(alice.id, "eth");
        assert.equal((await Handle.findOneByOrFail({ name: "cool" })).listed_at, null);
        assert.equal(await CryptoWallet.count({ where: { user_id: alice.id } }), 1);

        await handles.releaseHandle(alice.id, "cool");
        assert.equal(await Handle.findOneBy({ name: "cool" }), null);
        assert.match((await User.findOneByOrFail({ id: alice.id })).username, /^alice\d+$/);
    } finally {
        global.fetch = realFetch;
        await closeDatabase();
    }
});

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

test("gift codes are bought, revoked, reissued, delivered to friends and redeemed once", { timeout: 90_000 }, async () => {
    if (process.env.GIFT_CODES_TEST_CHILD !== "1") {
        const directory = mkdtempSync(path.join(tmpdir(), "meowcord-gift-test-"));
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
                    GIFT_CODES_TEST_CHILD: "1",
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
    const { User, Relationship, GiftCode, Message } = require("../../dist/database/entities");
    const { Config } = require("../../dist/util/util/Config.js");
    const gifts = require("../../dist/api/util/utility/gifts.js");
    const NITRO_SKU = "521847234246082599";
    const NITRO_MONTHLY = "511651880837840896";
    const BASIC_SKU = "978380684370378762";
    const BASIC_YEARLY = "1024422698568122368";
    try {
        await initDatabase();
        await Config.init();
        const buyer = await User.register({ username: "gift_buyer", password: "gift-test-only" });
        const friend = await User.register({ username: "gift_friend", password: "gift-test-only" });
        const stranger = await User.register({ username: "gift_stranger", password: "gift-test-only" });
        await Relationship.create({ from_id: buyer.id, to_id: friend.id, type: 1 }).save();
        await Relationship.create({ from_id: friend.id, to_id: buyer.id, type: 1 }).save();

        await assert.rejects(gifts.createGiftCode(buyer.id, BASIC_SKU, NITRO_MONTHLY));
        await assert.rejects(gifts.createGiftCode(buyer.id, NITRO_SKU, null));

        const gift = await gifts.createGiftCode(buyer.id, NITRO_SKU, NITRO_MONTHLY, 2);
        assert.match(gift.code, /^[A-Za-z0-9]{16}$/);
        const resolved = await gifts.resolveGiftCode(gift.code);
        assert.equal(resolved.store_listing.sku.id, NITRO_SKU);
        assert.equal(resolved.store_listing.sku.application_id, gifts.PREMIUM_APPLICATION_ID);
        assert.equal(resolved.subscription_plan.id, NITRO_MONTHLY);
        assert.equal(resolved.gift_style, 2);
        assert.equal(resolved.redeemed, false);

        const giftable = await gifts.listGiftableEntitlements(buyer.id);
        assert.equal(giftable.length, 1);
        assert.equal(giftable[0].type, 6);
        assert.equal(giftable[0].gifter_user_id, null);
        assert.equal(giftable[0].subscription_plan.id, NITRO_MONTHLY);

        await assert.rejects(gifts.reissueGiftCode(buyer.id, NITRO_SKU, NITRO_MONTHLY), /no unsent gifts/);
        await gifts.revokeGiftCode(buyer.id, gift.code);
        await assert.rejects(gifts.resolveGiftCode(gift.code));
        assert.deepEqual(await gifts.listGiftCodes(buyer.id, NITRO_SKU, NITRO_MONTHLY), []);
        assert.equal((await gifts.listGiftableEntitlements(buyer.id)).length, 1);

        const reissued = await gifts.reissueGiftCode(buyer.id, NITRO_SKU, NITRO_MONTHLY);
        assert.notEqual(reissued.code, gift.code);
        assert.equal(reissued.entitlement_id, gift.entitlement_id);
        assert.equal(reissued.gift_style, 2);
        assert.equal((await gifts.listGiftCodes(buyer.id, NITRO_SKU, NITRO_MONTHLY)).length, 1);

        const redeemed = await gifts.redeemGiftCode(reissued.code, friend.id);
        assert.equal(redeemed.id, gift.entitlement_id);
        assert.equal((await User.findOneByOrFail({ id: friend.id })).premium_type, 2);
        await assert.rejects(gifts.redeemGiftCode(reissued.code, stranger.id), /already been redeemed/);
        assert.deepEqual(await gifts.listGiftableEntitlements(buyer.id), []);
        assert.equal((await GiftCode.findOneByOrFail({ code: reissued.code })).redeemed_by, friend.id);

        const own = await gifts.createGiftCode(buyer.id, BASIC_SKU, BASIC_YEARLY);
        await gifts.redeemGiftCode(own.code, buyer.id);
        assert.equal((await User.findOneByOrFail({ id: buyer.id })).premium_type, 3);

        await assert.rejects(gifts.assertGiftRecipient(buyer.id, stranger.id));
        await assert.rejects(gifts.assertGiftRecipient(buyer.id, buyer.id));
        await gifts.assertGiftRecipient(buyer.id, friend.id);
        const sent = await gifts.createGiftCode(buyer.id, NITRO_SKU, NITRO_MONTHLY);
        await gifts.deliverGift(sent, friend.id, "https://chat.example", "  enjoy  ");
        const message = await Message.findOneOrFail({ where: { author_id: buyer.id }, order: { id: "DESC" } });
        assert.equal(message.content, `enjoy\nhttps://chat.example/gift/${sent.code}`);
    } finally {
        await closeDatabase();
    }
});

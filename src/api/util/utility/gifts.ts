import { randomInt } from "node:crypto";
import { In, IsNull } from "typeorm";
import { GiftCode, PremiumSubscription, Relationship, User } from "@spacebar/database";
import { ApiError, Collectibles, DiscordApiErrors, emitEvent, Snowflake } from "@spacebar/util";
import { grantCollectible } from "./collectiblePurchases";
import { COLLECTIBLES_APPLICATION_ID } from "./storefrontProducts";
import { sendSystemDMFrom } from "./systemAccounts";
import { RelationshipType } from "@spacebar/schemas";
import { addPeriod, checkoutContext, findPlan, PREMIUM_PLANS, planResponse, startSubscription, SUBSCRIPTION_STATUS, syncPremium } from "./premium";

export const PREMIUM_APPLICATION_ID = "521842831262875670";
export const PREMIUM_APPLICATION = {
    id: PREMIUM_APPLICATION_ID,
    name: "Nitro",
    icon: null,
    description: "",
    summary: "",
    type: null,
    cover_image: null,
    flags: 0,
    hook: true,
    verify_key: "",
    is_monetized: false,
    bot_public: false,
    bot_require_code_grant: false,
};
const SKU_TYPE_DURABLE = 2;
const ENTITLEMENT_TYPE_USER_GIFT = 6;
const SKU_TYPE_SUBSCRIPTION_GROUP = 6;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const CODE_LENGTH = 16;
const PREMIUM_RANK: Record<number, number> = { 0: 0, 3: 1, 1: 2, 2: 3 };

export const GiftErrors = {
    ALREADY_REDEEMED: () => new ApiError("This gift has already been redeemed.", 50050, 400),
    NO_SPARE_GIFT: () => new ApiError("There are no unsent gifts left for this item.", 100024, 400),
};

const newCode = () => Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

const isPremiumSku = (sku_id: string) => PREMIUM_PLANS.some((plan) => plan.sku_id === sku_id && plan.premium_type);

export async function assertGiftable(sku_id: string, subscription_plan_id?: string | null) {
    if (subscription_plan_id) {
        const plan = findPlan(subscription_plan_id);
        if (!plan?.premium_type || plan.sku_id !== sku_id) throw DiscordApiErrors.INVALID_SKU;
        return;
    }
    if (isPremiumSku(sku_id)) throw DiscordApiErrors.INVALID_SKU;
    if (!(await Collectibles.grantable(sku_id)).length) throw DiscordApiErrors.UNKNOWN_SKU;
}

export async function createGiftCode(user_id: string, sku_id: string, subscription_plan_id?: string | null, gift_style?: number | null) {
    await assertGiftable(sku_id, subscription_plan_id);
    for (let attempt = 0; attempt < 5; attempt++) {
        const code = newCode();
        if (await GiftCode.existsBy({ code })) continue;
        const gift = await GiftCode.create({
            code,
            entitlement_id: Snowflake.generate(),
            sku_id,
            subscription_plan_id: subscription_plan_id || null,
            user_id,
            gift_style: Number.isInteger(gift_style) ? gift_style : null,
            created_at: new Date(),
            redeemed_by: null,
            redeemed_at: null,
            revoked: false,
        }).save();
        await emitEvent({ event: "GIFT_CODE_CREATE", user_id, data: await giftCodeResponse(gift) });
        return gift;
    }
    throw new Error("Couldn't allocate a gift code");
}

async function storeListing(sku_id: string, premium: boolean) {
    const application_id = premium ? PREMIUM_APPLICATION_ID : COLLECTIBLES_APPLICATION_ID;
    const name = premium
        ? (PREMIUM_PLANS.find((plan) => plan.sku_id === sku_id)?.name.replace(/ (Monthly|Yearly)$/, "") ?? "Nitro")
        : ((await Collectibles.product(sku_id))?.name ?? "");
    return {
        id: sku_id,
        summary: "",
        sku: {
            id: sku_id,
            type: premium ? SKU_TYPE_SUBSCRIPTION_GROUP : SKU_TYPE_DURABLE,
            dependent_sku_id: null,
            application_id,
            application: premium ? PREMIUM_APPLICATION : null,
            manifest_labels: null,
            access_type: 1,
            name,
            features: [],
            release_date: null,
            premium: false,
            slug: sku_id,
            flags: 0,
            show_age_gate: false,
        },
    };
}

export async function giftCodeResponse(gift: GiftCode, { withPlan = true }: { withPlan?: boolean } = {}) {
    const user = await User.findOne({ where: { id: gift.user_id } });
    const plan = gift.subscription_plan_id ? findPlan(gift.subscription_plan_id) : undefined;
    return {
        code: gift.code,
        sku_id: gift.sku_id,
        application_id: plan ? PREMIUM_APPLICATION_ID : COLLECTIBLES_APPLICATION_ID,
        uses: gift.redeemed_by ? 1 : 0,
        max_uses: 1,
        expires_at: null,
        redeemed: !!gift.redeemed_by,
        revoked: gift.revoked,
        created_at: gift.created_at.toISOString(),
        batch_id: null,
        store_listing: await storeListing(gift.sku_id, !!plan),
        subscription_plan_id: gift.subscription_plan_id,
        subscription_plan: withPlan && plan ? planResponse(plan) : null,
        subscription_trial: null,
        promotion: null,
        entitlement_branches: null,
        flags: 0,
        gift_style: gift.gift_style,
        user: user ? user.toPublicUser() : null,
    };
}

async function findLiveGift(code: string) {
    const gift = await GiftCode.findOne({ where: { code } });
    if (!gift || gift.revoked) throw DiscordApiErrors.UNKNOWN_GIFT_CODE;
    return gift;
}

export const resolveGiftCode = async (code: string, withPlan = true) => giftCodeResponse(await findLiveGift(code), { withPlan });

async function grantPremiumGift(user_id: string, plan_id: string) {
    const plan = findPlan(plan_id)!;
    const now = new Date();
    const live = await PremiumSubscription.find({ where: { user_id, status: In([SUBSCRIPTION_STATUS.ACTIVE, SUBSCRIPTION_STATUS.CANCELED]) } });
    const current = live.find((sub) => findPlan(sub.plan_id)?.premium_type);
    const currentType = current ? (findPlan(current.plan_id)?.premium_type ?? 0) : 0;
    if (current && PREMIUM_RANK[currentType] >= PREMIUM_RANK[plan.premium_type!]) {
        current.current_period_end = addPeriod(current.current_period_end > now ? current.current_period_end : now, plan);
        await current.save();
        await syncPremium(user_id);
        return current;
    }
    return startSubscription(user_id, plan.id);
}

export async function redeemGiftCode(code: string, user_id: string) {
    const gift = await findLiveGift(code);
    if (gift.redeemed_by) throw GiftErrors.ALREADY_REDEEMED();
    const claimed = await GiftCode.createQueryBuilder()
        .update()
        .set({ redeemed_by: user_id, redeemed_at: new Date() })
        .where({ code, redeemed_by: IsNull(), revoked: false })
        .execute();
    if (!claimed.affected) throw GiftErrors.ALREADY_REDEEMED();
    try {
        if (gift.subscription_plan_id) await grantPremiumGift(user_id, gift.subscription_plan_id);
        else await grantCollectible(user_id, gift.sku_id);
    } catch (error) {
        await GiftCode.update({ code }, { redeemed_by: null, redeemed_at: null });
        throw error;
    }
    const user = await User.findOneOrFail({ where: { id: user_id } });
    await emitEvent({ event: "USER_UPDATE", user_id, data: user.toPrivateUser() });
    await Promise.all([...new Set([gift.user_id, user_id])].map((target) => emitEvent({ event: "GIFT_CODE_UPDATE", user_id: target, data: { code, uses: 1 } })));
    return {
        id: gift.entitlement_id,
        sku_id: gift.sku_id,
        application_id: gift.subscription_plan_id ? PREMIUM_APPLICATION_ID : COLLECTIBLES_APPLICATION_ID,
        user_id,
        gift_code_flags: 0,
        type: 3,
        deleted: false,
        consumed: false,
        gifter_user_id: gift.user_id,
        subscription_plan_id: gift.subscription_plan_id,
    };
}

export async function listGiftCodes(user_id: string, sku_id?: string, subscription_plan_id?: string) {
    const gifts = await GiftCode.find({ where: { user_id, revoked: false, redeemed_by: IsNull() }, order: { created_at: "DESC" } });
    const matching = gifts.filter((gift) => (!sku_id || gift.sku_id === sku_id) && (!subscription_plan_id || gift.subscription_plan_id === subscription_plan_id));
    return Promise.all(matching.map((gift) => giftCodeResponse(gift)));
}

export async function revokeGiftCode(user_id: string, code: string) {
    const gift = await GiftCode.findOne({ where: { code, user_id } });
    if (!gift || gift.revoked) throw DiscordApiErrors.UNKNOWN_GIFT_CODE;
    if (gift.redeemed_by) throw GiftErrors.ALREADY_REDEEMED();
    gift.revoked = true;
    await gift.save();
}

export const giftPurchasePreview = (sku_id: string, subscription_plan_id?: string | null) => ({
    amount: 0,
    subtotal: 0,
    tax: 0,
    tax_inclusive: true,
    currency: "usd",
    invoice_items: [
        {
            id: "0",
            amount: 0,
            discounts: [],
            sku_id,
            subscription_plan_id: subscription_plan_id ?? null,
            subscription_plan_price: 0,
            plan_price: 0,
            quantity: 1,
            proration: false,
            tenant_metadata: {},
        },
    ],
    payment_legs: [],
    checkout_context: checkoutContext(),
});

export async function assertGiftRecipient(user_id: string, recipient_id: string) {
    if (recipient_id === user_id) throw DiscordApiErrors.CANNOT_SELF_REDEEM_GIFT;
    const friends = await Relationship.count({
        where: [
            { from_id: user_id, to_id: recipient_id, type: RelationshipType.FRIEND },
            { from_id: recipient_id, to_id: user_id, type: RelationshipType.FRIEND },
        ],
    });
    if (friends < 2) throw DiscordApiErrors.UNKNOWN_USER;
}

export async function deliverGift(gift: GiftCode, recipient_id: string, origin: string, custom_message?: string | null) {
    const sender = await User.findOneOrFail({ where: { id: gift.user_id } });
    const link = `${origin}/gift/${gift.code}`;
    const note = typeof custom_message === "string" ? custom_message.trim().slice(0, 190) : "";
    await sendSystemDMFrom(sender, recipient_id, { content: note ? `${note}\n${link}` : link });
}

export async function listGiftableEntitlements(user_id: string) {
    const gifts = await GiftCode.find({ where: { user_id, redeemed_by: IsNull() }, order: { created_at: "ASC" } });
    return Promise.all(
        gifts.map(async (gift) => {
            const plan = gift.subscription_plan_id ? findPlan(gift.subscription_plan_id) : undefined;
            return {
                id: gift.entitlement_id,
                sku_id: gift.sku_id,
                application_id: plan ? PREMIUM_APPLICATION_ID : COLLECTIBLES_APPLICATION_ID,
                user_id,
                gifter_user_id: null,
                type: ENTITLEMENT_TYPE_USER_GIFT,
                branches: [],
                starts_at: null,
                ends_at: null,
                consumed: false,
                deleted: false,
                gift_code_flags: 0,
                gift_style: gift.gift_style,
                subscription_plan: plan ? planResponse(plan) : null,
                sku: (await storeListing(gift.sku_id, !!plan)).sku,
            };
        }),
    );
}

export async function reissueGiftCode(user_id: string, sku_id: string, subscription_plan_id?: string | null, gift_style?: number | null) {
    const spare = await GiftCode.findOne({
        where: { user_id, sku_id, subscription_plan_id: subscription_plan_id || IsNull(), revoked: true, redeemed_by: IsNull() },
        order: { created_at: "ASC" },
    });
    if (!spare) throw GiftErrors.NO_SPARE_GIFT();
    for (let attempt = 0; attempt < 5; attempt++) {
        const code = newCode();
        if (await GiftCode.existsBy({ code })) continue;
        const moved = await GiftCode.createQueryBuilder()
            .update()
            .set({ code, revoked: false, gift_style: Number.isInteger(gift_style) ? gift_style : spare.gift_style, created_at: new Date() })
            .where({ code: spare.code, revoked: true, redeemed_by: IsNull() })
            .execute();
        if (!moved.affected) throw GiftErrors.NO_SPARE_GIFT();
        const gift = await GiftCode.findOneOrFail({ where: { code } });
        await emitEvent({ event: "GIFT_CODE_CREATE", user_id, data: await giftCodeResponse(gift) });
        return gift;
    }
    throw new Error("Couldn't allocate a gift code");
}

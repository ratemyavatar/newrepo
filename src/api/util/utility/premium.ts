import { In } from "typeorm";
import { effectivePremiumSince, Snowflake, storedPremiumSince } from "@spacebar/util";
import { PremiumSubscription, User } from "@spacebar/database";
import { BOOST_PLAN_IDS, syncBoostSlots } from "./guildBoosts";

export const SUBSCRIPTION_STATUS = { ACTIVE: 1, CANCELED: 3, ENDED: 4 } as const;
export const FREE_PAYMENT_SOURCE_ID = "1000000000000000001";

const MONTH = 1;
const YEAR = 2;

interface PremiumPlan {
    id: string;
    name: string;
    sku_id: string;
    interval: number;
    interval_count: number;
    premium_type?: number;
}

const SKU = { TIER_0: "978380684370378762", TIER_1: "521846918637420545", TIER_2: "521847234246082599", GUILD: "590663762298667008", LEGACY: "521842865731534868" };

export const PREMIUM_PLANS: PremiumPlan[] = [
    { id: "978380692553465866", name: "Nitro Basic Monthly", sku_id: SKU.TIER_0, interval: MONTH, interval_count: 1, premium_type: 3 },
    { id: "1024422698568122368", name: "Nitro Basic Yearly", sku_id: SKU.TIER_0, interval: YEAR, interval_count: 1, premium_type: 3 },
    { id: "511651871736201216", name: "Nitro Classic Monthly", sku_id: SKU.TIER_1, interval: MONTH, interval_count: 1, premium_type: 1 },
    { id: "511651876987469824", name: "Nitro Classic Yearly", sku_id: SKU.TIER_1, interval: YEAR, interval_count: 1, premium_type: 1 },
    { id: "511651880837840896", name: "Nitro Monthly", sku_id: SKU.TIER_2, interval: MONTH, interval_count: 1, premium_type: 2 },
    { id: "511651885459963904", name: "Nitro Yearly", sku_id: SKU.TIER_2, interval: YEAR, interval_count: 1, premium_type: 2 },
    { id: "642251038925127690", name: "Nitro 3 Month", sku_id: SKU.TIER_2, interval: MONTH, interval_count: 3, premium_type: 2 },
    { id: "944037208325619722", name: "Nitro 6 Month", sku_id: SKU.TIER_2, interval: MONTH, interval_count: 6, premium_type: 2 },
    { id: "590665532894740483", name: "Server Boost Monthly", sku_id: SKU.GUILD, interval: MONTH, interval_count: 1 },
    { id: "590665538238152709", name: "Server Boost Yearly", sku_id: SKU.GUILD, interval: YEAR, interval_count: 1 },
    { id: "511651856145973248", name: "Nitro Classic Monthly (Legacy)", sku_id: SKU.LEGACY, interval: MONTH, interval_count: 1 },
    { id: "511651860671627264", name: "Nitro Classic Yearly (Legacy)", sku_id: SKU.LEGACY, interval: YEAR, interval_count: 1 },
];

const PREMIUM_RANK: Record<number, number> = { 0: 0, 3: 1, 1: 2, 2: 3 };

export const findPlan = (id: string) => PREMIUM_PLANS.find((plan) => plan.id === id);

const price = (currency: string) => [{ currency, amount: 0, exponent: 2 }];

export const planResponse = (plan: PremiumPlan, country_code = "US", currency = "usd") => {
    const entry = { country_prices: { country_code, prices: price(currency) }, payment_source_prices: { [FREE_PAYMENT_SOURCE_ID]: price(currency) } };
    return {
        id: plan.id,
        name: plan.name,
        interval: plan.interval,
        interval_count: plan.interval_count,
        tax_inclusive: true,
        sku_id: plan.sku_id,
        currency,
        price: 0,
        price_tier: null,
        prices: Object.fromEntries([0, 1, 2, 3, 4, 5].map((type) => [type, entry])),
    };
};

export const plansForSku = (sku_id: string, country_code?: string) => PREMIUM_PLANS.filter((plan) => plan.sku_id === sku_id).map((plan) => planResponse(plan, country_code));

export const freePaymentSource = (name: string) => ({
    id: FREE_PAYMENT_SOURCE_ID,
    type: 1,
    invalid: false,
    flags: 0,
    deleted_at: null,
    brand: "unknown",
    last_4: "0000",
    expires_month: 12,
    expires_year: 2099,
    billing_address: { name, line_1: "", line_2: null, city: "", state: "", country: "US", postal_code: "" },
    country: "US",
    payment_gateway: 1,
    payment_gateway_source_id: "free",
    default: true,
});

export const checkoutContext = (name = "Free") => ({
    payment_sources: [{ ...freePaymentSource(name), enabled: true, allowed_currencies: ["usd"] }],
    store_country: { country: "US" },
    allowed_currencies: ["usd"],
    available_plans: [],
});

export const addPeriod = (from: Date, plan: PremiumPlan) => {
    const next = new Date(from);
    if (plan.interval === YEAR) next.setUTCFullYear(next.getUTCFullYear() + plan.interval_count);
    else next.setUTCMonth(next.getUTCMonth() + plan.interval_count);
    return next;
};

export const isBoostPlan = (plan_id: string) => BOOST_PLAN_IDS.includes(plan_id);

const subscriptionItems = (sub: PremiumSubscription) => {
    if (isBoostPlan(sub.plan_id)) return [{ id: sub.id, plan_id: sub.plan_id, quantity: sub.boost_quantity }];
    const items = [{ id: sub.id, plan_id: sub.plan_id, quantity: 1 }];
    if (sub.boost_quantity > 0) items.push({ id: `${sub.id}1`, plan_id: BOOST_PLAN_IDS[findPlan(sub.plan_id)?.interval === YEAR ? 1 : 0], quantity: sub.boost_quantity });
    return items;
};

export async function startBoostSubscription(user_id: string, plan_id: string, quantity: number) {
    const plan = findPlan(plan_id);
    if (!plan || !isBoostPlan(plan_id)) return null;
    const now = new Date();
    const sub = PremiumSubscription.create({
        id: Snowflake.generate(),
        user_id,
        plan_id,
        status: SUBSCRIPTION_STATUS.ACTIVE,
        boost_quantity: quantity,
        created_at: now,
        current_period_start: now,
        current_period_end: addPeriod(now, plan),
        canceled_at: null,
    });
    await sub.save();
    await syncPremium(user_id);
    return sub;
}

export const subscriptionResponse = (sub: PremiumSubscription) => ({
    id: sub.id,
    type: 1,
    created_at: sub.created_at.toISOString(),
    canceled_at: sub.canceled_at?.toISOString() ?? null,
    current_period_start: sub.current_period_start.toISOString(),
    current_period_end: sub.current_period_end.toISOString(),
    status: sub.status,
    payment_source_id: FREE_PAYMENT_SOURCE_ID,
    payment_gateway: 1,
    payment_gateway_plan_id: sub.plan_id,
    payment_gateway_subscription_id: null,
    plan_id: sub.plan_id,
    items: subscriptionItems(sub),
    renewal_mutations: null,
    currency: "usd",
    price: 0,
    metadata: {},
    trial_id: null,
    trial_ends_at: null,
    pause_ends_at: null,
    streak_started_at: sub.created_at.toISOString(),
    use_storekit_resubscribe: false,
    user_id: sub.user_id,
});

export { effectivePremiumSince };

export async function syncPremium(user_id: string) {
    const now = new Date();
    const all = await PremiumSubscription.find({ where: { user_id } });
    if (!all.length) {
        await syncBoostSlots(user_id, [], null);
        return [];
    }
    const subs = all.filter((sub) => sub.status === SUBSCRIPTION_STATUS.ACTIVE || sub.status === SUBSCRIPTION_STATUS.CANCELED);
    let premium_type = 0;
    let nitroSubscriptionId: string | null = null;
    const live: PremiumSubscription[] = [];
    for (const sub of subs) {
        const plan = findPlan(sub.plan_id);
        if (!plan) continue;
        if (sub.current_period_end <= now) {
            if (sub.status === SUBSCRIPTION_STATUS.CANCELED) {
                sub.status = SUBSCRIPTION_STATUS.ENDED;
                await sub.save();
                continue;
            }
            while (sub.current_period_end <= now) {
                sub.current_period_start = sub.current_period_end;
                sub.current_period_end = addPeriod(sub.current_period_end, plan);
            }
            await sub.save();
        }
        live.push(sub);
        if (plan.premium_type === 2) nitroSubscriptionId = sub.id;
        if (plan.premium_type && PREMIUM_RANK[plan.premium_type] > PREMIUM_RANK[premium_type]) premium_type = plan.premium_type;
    }
    await syncBoostSlots(user_id, live, nitroSubscriptionId);
    const user = await User.findOne({ where: { id: user_id }, select: { id: true, premium: true, premium_type: true, premium_since: true } });
    if (!user) return subs;
    const since = premium_type ? (user.premium_type ? (user.premium_since ?? now) : now) : null;
    if (user.premium_type !== premium_type || user.premium !== !!premium_type || (user.premium_since?.getTime() ?? null) !== (since?.getTime() ?? null))
        await User.update({ id: user_id }, { premium_type, premium: !!premium_type, premium_since: since as Date });
    return subs;
}

export async function startSubscription(user_id: string, plan_id: string) {
    const plan = findPlan(plan_id);
    if (!plan?.premium_type) return null;
    const now = new Date();
    const existing = await PremiumSubscription.find({ where: { user_id, status: In([SUBSCRIPTION_STATUS.ACTIVE, SUBSCRIPTION_STATUS.CANCELED]) } });
    const current = existing.find((sub) => findPlan(sub.plan_id)?.premium_type);
    if (current) {
        current.plan_id = plan.id;
        current.status = SUBSCRIPTION_STATUS.ACTIVE;
        current.canceled_at = null;
        current.current_period_start = now;
        current.current_period_end = addPeriod(now, plan);
        await current.save();
        await syncPremium(user_id);
        return current;
    }
    const sub = PremiumSubscription.create({
        id: Snowflake.generate(),
        user_id,
        plan_id: plan.id,
        status: SUBSCRIPTION_STATUS.ACTIVE,
        created_at: now,
        current_period_start: now,
        current_period_end: addPeriod(now, plan),
        canceled_at: null,
    });
    await sub.save();
    await syncPremium(user_id);
    return sub;
}

export async function setPremiumTier(user_id: string, premium_type: number) {
    if (premium_type) {
        const plan = PREMIUM_PLANS.find((item) => item.premium_type === premium_type && item.interval === MONTH && item.interval_count === 1);
        if (!plan) throw new Error(`No monthly plan for premium type ${premium_type}`);
        await startSubscription(user_id, plan.id);
        return;
    }
    const now = new Date();
    const live = await PremiumSubscription.find({ where: { user_id, status: In([SUBSCRIPTION_STATUS.ACTIVE, SUBSCRIPTION_STATUS.CANCELED]) } });
    for (const sub of live.filter((item) => findPlan(item.plan_id)?.premium_type)) {
        sub.status = SUBSCRIPTION_STATUS.ENDED;
        sub.canceled_at = sub.canceled_at ?? now;
        sub.current_period_end = now;
        await sub.save();
    }
    await syncPremium(user_id);
    await User.update({ id: user_id }, { premium_type: 0, premium: false, premium_since: null as unknown as Date });
}

export async function setPremiumSince(user_id: string, shown: Date) {
    const user = await User.findOne({ where: { id: user_id }, select: { id: true, premium_type: true } });
    if (!user?.premium_type) return;
    await User.update({ id: user_id }, { premium_since: storedPremiumSince(shown) });
    await syncPremium(user_id);
}

const TENURE_STEPS = [72, 60, 36, 24, 12, 6, 3, 1];
const MONTH_MS = (365.25 / 12) * 24 * 60 * 60 * 1000;

const TENURE_ICONS: Record<number, string> = { 1: "bronze", 3: "silver", 6: "gold", 12: "platinum", 24: "diamond", 36: "emerald", 60: "ruby", 72: "opal" };

export function premiumBadges(user: Pick<User, "premium_type" | "premium_since">, origin: string) {
    if (!user.premium_type || !user.premium_since) return [];
    const since = effectivePremiumSince(user.premium_since)!;
    const description = `Subscriber since ${since.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}`;
    const link = `${origin}/settings/premium`;
    const months = (Date.now() - since.getTime()) / MONTH_MS;
    const step = user.premium_type === 2 ? TENURE_STEPS.find((required) => months >= required) : undefined;
    if (step) return [{ id: `premium_tenure_${step}_month_v2`, description, icon: `nitro_${TENURE_ICONS[step]}`, link }];
    return [{ id: "premium", description, icon: user.premium_type === 3 ? "nitro_basic" : "nitro_subscriber", link }];
}

const BOOSTER_STEPS = [24, 18, 15, 12, 9, 6, 3, 2, 0];

export function boosterBadges(since: Date | null, origin: string) {
    if (!since) return [];
    const months = (Date.now() - since.getTime()) / MONTH_MS;
    const level = BOOSTER_STEPS.length - BOOSTER_STEPS.findIndex((required) => months >= required);
    const description = `Server boosting since ${since.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}`;
    return [{ id: `guild_booster_lvl${level}`, description, icon: `guild_booster_lvl${level}_v2`, link: `${origin}/settings/premium` }];
}

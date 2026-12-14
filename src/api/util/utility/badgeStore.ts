import { In } from "typeorm";
import { HTTPError } from "lambert-server/HTTPError";
import { Badge, BadgeOrder, BadgeOrderStatus, User } from "@spacebar/database";
import { Config, emitEvent, handleFile, Snowflake } from "@spacebar/util";
import { isRecentQuote, quoteSol } from "./solPrice";
import { sendSystemDM } from "./systemAccounts";

export const BADGE_ORDER_STATUSES: BadgeOrderStatus[] = ["pending", "approved", "rejected"];
const MAX_PENDING_ORDERS = 3;
const DESCRIPTION_LIMIT = 64;
const TX_SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{32,100}$/;

const settings = () => Config.get().badgeStore;

const priceUsd = () => {
    const usd = Number(settings().priceUsd);
    return Number.isFinite(usd) && usd > 0 ? usd : null;
};

const fixedSol = () => {
    const sol = settings().fixedPriceSol?.trim();
    return sol && Number(sol) > 0 ? sol : null;
};

export const badgeStoreInfo = async () => {
    const { enabled, solAddress } = settings();
    const usd = priceUsd();
    const fixed = fixedSol();
    const quote = fixed ? null : usd ? await quoteSol(usd) : null;
    const amount_sol = fixed ?? quote?.amount_sol ?? null;
    return {
        enabled: enabled && !!solAddress && !!amount_sol,
        address: solAddress,
        amount_sol,
        amount_usd: fixed ? null : (usd?.toFixed(2) ?? null),
        sol_usd: quote?.sol_usd ?? null,
        currency: "SOL",
    };
};

const pickUser = (user?: User | null) =>
    user ? { id: user.id, username: user.username, discriminator: user.discriminator, global_name: user.global_name ?? null, avatar: user.avatar ?? null } : null;

export async function describeBadgeOrders(orders: BadgeOrder[]) {
    const ids = [...new Set(orders.flatMap((order) => [order.user_id, order.reviewed_by]).filter((id): id is string => !!id))];
    const users = ids.length ? await User.find({ where: { id: In(ids) }, select: { id: true, username: true, discriminator: true, global_name: true, avatar: true } }) : [];
    const byId = new Map(users.map((user) => [user.id, user]));
    return orders.map((order) => ({
        id: order.id,
        user: pickUser(byId.get(order.user_id)) ?? { id: order.user_id },
        description: order.description,
        icon: order.icon,
        amount_sol: order.amount_sol,
        amount_usd: order.amount_usd,
        address: order.address,
        tx_signature: order.tx_signature,
        status: order.status,
        created_at: order.created_at.toISOString(),
        reviewed_at: order.reviewed_at?.toISOString() ?? null,
        reviewed_by: order.reviewed_by ? (pickUser(byId.get(order.reviewed_by)) ?? { id: order.reviewed_by }) : null,
        badge_id: order.badge_id,
    }));
}

export const describeBadgeOrder = async (order: BadgeOrder) => (await describeBadgeOrders([order]))[0];

const cleanSignature = (value: unknown) => {
    if (value == null || value === "") return null;
    if (typeof value !== "string" || !TX_SIGNATURE.test(value.trim())) throw new HTTPError("tx_signature must be a Solana transaction signature", 400);
    return value.trim();
};

async function findReviewer() {
    const username = settings().reviewerUsername?.trim();
    if (!username) return null;
    const matches = await User.find({ where: { username }, order: { created_at: "ASC" }, select: { id: true, username: true, discriminator: true, bot: true } });
    return matches.find((user) => !user.bot && user.discriminator === "0") ?? matches.find((user) => !user.bot) ?? null;
}

const iconUrl = (icon: string) => `${(Config.get().cdn.endpointPublic ?? "").replace(/\/$/, "")}/badge-icons/${icon}.png`;

async function notifyReviewer(order: BadgeOrder, buyer: User, origin: string) {
    const reviewer = await findReviewer();
    if (!reviewer) return;
    const content = [
        `**New custom badge order** from **${buyer.global_name || buyer.username}** (@${buyer.username}, \`${buyer.id}\`)`,
        `Badge text: ${order.description}`,
        `Badge image: ${iconUrl(order.icon)}`,
        `Amount: **${order.amount_sol} SOL**${order.amount_usd ? ` ($${order.amount_usd})` : ""} to \`${order.address}\``,
        order.tx_signature ? `Transaction: https://solscan.io/tx/${order.tx_signature}` : `Transaction: not given, check https://solscan.io/account/${order.address}`,
        `Once you've confirmed the payment, approve or reject it here: ${origin}/admin/#/badge-orders`,
    ].join("\n");
    await sendSystemDM("official", reviewer.id, { content });
}

export async function createBadgeOrder(user_id: string, body: { description?: unknown; icon_data?: unknown; tx_signature?: unknown; amount_sol?: unknown }, origin: string) {
    const { enabled, solAddress } = settings();
    if (!enabled || !solAddress) throw new HTTPError("Custom badges aren't for sale right now", 403);
    const fixed = fixedSol();
    const usd = fixed ? null : priceUsd();
    const quoted = typeof body.amount_sol === "string" ? body.amount_sol : null;
    let amount_sol = fixed;
    if (!amount_sol) {
        if (!usd) throw new HTTPError("Custom badges aren't for sale right now", 403);
        if (quoted && isRecentQuote(quoted)) amount_sol = quoted;
        else {
            const quote = await quoteSol(usd);
            if (!quote) throw new HTTPError("Couldn't get the SOL price right now, try again in a minute", 503);
            if (quoted) throw new HTTPError(`The SOL price changed. The badge now costs ${quote.amount_sol} SOL, so check the amount and try again`, 409);
            amount_sol = quote.amount_sol;
        }
    }
    const description = typeof body.description === "string" ? body.description.trim().replace(/\s+/g, " ") : "";
    if (!description || description.length > DESCRIPTION_LIMIT) throw new HTTPError(`description must be 1 to ${DESCRIPTION_LIMIT} characters`, 400);
    if (typeof body.icon_data !== "string" || !body.icon_data.startsWith("data:image/")) throw new HTTPError("icon_data must be a data: URI image", 400);
    const tx_signature = cleanSignature(body.tx_signature);
    if ((await BadgeOrder.count({ where: { user_id, status: "pending" } })) >= MAX_PENDING_ORDERS)
        throw new HTTPError(`You already have ${MAX_PENDING_ORDERS} badge orders waiting for review`, 400);
    const icon = await handleFile("/badge-icons", body.icon_data);
    if (!icon) throw new HTTPError("icon_data must be a data: URI image", 400);
    const buyer = await User.findOneOrFail({ where: { id: user_id } });
    const order = await BadgeOrder.create({
        id: Snowflake.generate(),
        user_id,
        description,
        icon,
        amount_sol,
        amount_usd: usd ? usd.toFixed(2) : null,
        address: solAddress,
        tx_signature,
        status: "pending",
        created_at: new Date(),
        reviewed_at: null,
        reviewed_by: null,
        badge_id: null,
    }).save();
    await notifyReviewer(order, buyer, origin).catch((error) => console.error("[Badge store] couldn't message the reviewer", error));
    return order;
}

export async function reviewBadgeOrder(order_id: string, reviewer_id: string, action: "approve" | "reject", note?: string | null) {
    const order = await BadgeOrder.findOne({ where: { id: order_id } });
    if (!order) throw new HTTPError("Unknown badge order", 404);
    if (order.status !== "pending") throw new HTTPError(`This order was already ${order.status}`, 400);
    const claimed = await BadgeOrder.createQueryBuilder()
        .update()
        .set({ status: action === "approve" ? "approved" : "rejected", reviewed_at: new Date(), reviewed_by: reviewer_id })
        .where({ id: order_id, status: "pending" })
        .execute();
    if (!claimed.affected) throw new HTTPError("This order was already reviewed", 400);
    const extra = note?.trim() ? `\n\nNote from staff: ${note.trim()}` : "";
    if (action === "approve") {
        const badge = await Badge.create({ id: Snowflake.generate(), description: order.description, icon: order.icon }).save();
        await BadgeOrder.update({ id: order_id }, { badge_id: badge.id });
        const user = await User.findOne({ where: { id: order.user_id } });
        if (user) {
            user.badge_ids = [...(user.badge_ids ?? []).filter((id) => id !== badge.id), badge.id];
            await User.update({ id: user.id }, { badge_ids: user.badge_ids });
            await emitEvent({ event: "USER_UPDATE", user_id: user.id, data: user.toPrivateUser() });
        }
        sendSystemDM("official", order.user_id, {
            content: `Your custom badge **${order.description}** was approved and is now on your profile. Thanks for your support!${extra}`,
        }).catch((error) => console.error("[Badge store] couldn't message the buyer", error));
    } else {
        sendSystemDM("official", order.user_id, {
            content: `Your custom badge order **${order.description}** wasn't approved.${extra || " If you already sent the payment, contact staff with the transaction signature so they can look again."}`,
        }).catch((error) => console.error("[Badge store] couldn't message the buyer", error));
    }
    return BadgeOrder.findOneOrFail({ where: { id: order_id } });
}

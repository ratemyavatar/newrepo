import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { BadgeOrder, GiftCode, PremiumSubscription, User } from "@spacebar/database";
import { findPlan, freePaymentSource } from "@spacebar/api/util/utility/premium";

const router = Router({ mergeParams: true });

const RECEIPT_STATUS = { PENDING: 1, PAID: 2, FAILED: 3, CANCELED: 4 } as const;
const PAYMENT_STATUS = { PENDING: 0, COMPLETED: 1, CANCELED: 5 } as const;
const RECEIPT_ICON = { NITRO: 1, NITRO_BASIC: 2, SHOP: 3 } as const;

type Source = ReturnType<typeof freePaymentSource>;

const receipt = (fields: {
    id: string;
    created_at: Date;
    cents: number;
    status: (typeof RECEIPT_STATUS)[keyof typeof RECEIPT_STATUS];
    icon: (typeof RECEIPT_ICON)[keyof typeof RECEIPT_ICON];
    description: string;
    source: Source | null;
    is_gift?: boolean;
}) => {
    const paymentStatus =
        fields.status === RECEIPT_STATUS.PAID ? PAYMENT_STATUS.COMPLETED : fields.status === RECEIPT_STATUS.PENDING ? PAYMENT_STATUS.PENDING : PAYMENT_STATUS.CANCELED;
    return {
        id: fields.id,
        created_at: fields.created_at.toISOString(),
        status: fields.status,
        icon: fields.icon,
        description: fields.description,
        is_gift: fields.is_gift ?? false,
        currency: "usd",
        subtotal: null,
        tax: 0,
        total: fields.cents,
        amount_refunded: 0,
        net: fields.cents,
        payments: [
            {
                id: fields.id,
                amount: fields.cents,
                status: paymentStatus,
                payment_source: fields.source,
                payment_gateway: fields.source?.payment_gateway ?? null,
            },
        ],
        sku: null,
        subscription: null,
        game_item: null,
        guild_product: null,
        refund: null,
        has_invoice_url: false,
        has_refund_invoice_urls: false,
    };
};

const BADGE_STATUS = { pending: RECEIPT_STATUS.PENDING, approved: RECEIPT_STATUS.PAID, rejected: RECEIPT_STATUS.CANCELED } as const;

const planIcon = (plan_id: string | null) => (plan_id && findPlan(plan_id)?.premium_type === 3 ? RECEIPT_ICON.NITRO_BASIC : RECEIPT_ICON.NITRO);

router.get(
    "/",
    route({
        description:
            "Your transaction history, newest first: Nitro and Server Boost subscriptions and Nitro gifts, which are free here, and custom badges paid in SOL, at their dollar price. Query: `limit`, `before` (the `cursor` of the previous page)",
    }),
    async (req: Request, res: Response) => {
        const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 100);
        const before = typeof req.query.before === "string" ? req.query.before : null;
        const user = await User.findOne({ where: { id: req.user_id }, select: { id: true, username: true, global_name: true } });
        const source = freePaymentSource(user?.global_name || user?.username || "Free");
        const [subscriptions, gifts, badges] = await Promise.all([
            PremiumSubscription.find({ where: { user_id: req.user_id }, order: { created_at: "DESC" }, take: 200 }),
            GiftCode.find({ where: { user_id: req.user_id }, order: { created_at: "DESC" }, take: 200 }),
            BadgeOrder.find({ where: { user_id: req.user_id }, order: { created_at: "DESC" }, take: 200 }),
        ]);
        const receipts = [
            ...subscriptions.map((sub) => {
                const name = findPlan(sub.plan_id)?.name ?? "Subscription";
                return receipt({
                    id: sub.id,
                    created_at: sub.created_at,
                    cents: 0,
                    status: RECEIPT_STATUS.PAID,
                    icon: planIcon(sub.plan_id),
                    description: sub.boost_quantity > 1 ? `${sub.boost_quantity}x ${name}` : name,
                    source,
                });
            }),
            ...gifts.map((gift) =>
                receipt({
                    id: gift.entitlement_id,
                    created_at: gift.created_at,
                    cents: 0,
                    status: gift.revoked ? RECEIPT_STATUS.CANCELED : RECEIPT_STATUS.PAID,
                    icon: planIcon(gift.subscription_plan_id),
                    description: findPlan(gift.subscription_plan_id ?? "")?.name ?? "Nitro",
                    source,
                    is_gift: true,
                }),
            ),
            ...badges.map((order) =>
                receipt({
                    id: order.id,
                    created_at: order.created_at,
                    cents: order.amount_usd ? Math.round(Number(order.amount_usd) * 100) : 0,
                    status: BADGE_STATUS[order.status],
                    icon: RECEIPT_ICON.SHOP,
                    description: `Custom badge: ${order.description} (${order.amount_sol} SOL)`,
                    source: null,
                }),
            ),
        ].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
        const start = before ? receipts.findIndex((item) => item.id === before) + 1 : 0;
        const page = start > 0 || !before ? receipts.slice(start, start + limit) : [];
        res.json({ receipts: page, cursor: start + limit < receipts.length && page.length ? page[page.length - 1].id : null });
    },
);

export default router;

import { Request, Response, Router } from "express";
import { HTTPError } from "lambert-server/HTTPError";
import { route } from "@spacebar/api/middlewares";
import { BadgeOrder, BadgeOrderStatus } from "@spacebar/database";
import { BADGE_ORDER_STATUSES, badgeStoreInfo, describeBadgeOrders } from "@spacebar/api/util/utility/badgeStore";

const router = Router({ mergeParams: true });

router.get("/", route({ right: "OPERATOR", spacebarOnly: true, description: "Custom badge orders, newest first, filtered by `status`" }), async (req: Request, res: Response) => {
    const status = typeof req.query.status === "string" ? req.query.status : "pending";
    if (status !== "all" && !BADGE_ORDER_STATUSES.includes(status as BadgeOrderStatus)) throw new HTTPError("Unknown status", 400);
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const where = status === "all" ? {} : { status: status as BadgeOrderStatus };
    const [orders, total] = await BadgeOrder.findAndCount({ where, order: { created_at: "DESC" }, take: limit, skip: offset });
    const counts = Object.fromEntries(await Promise.all(BADGE_ORDER_STATUSES.map(async (key) => [key, await BadgeOrder.count({ where: { status: key } })])));
    res.json({ orders: await describeBadgeOrders(orders), total, counts, store: await badgeStoreInfo() });
});

export default router;

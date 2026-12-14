import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { BadgeOrder } from "@spacebar/database";
import { requestOrigin } from "@spacebar/util";
import { badgeStoreInfo, createBadgeOrder, describeBadgeOrder, describeBadgeOrders } from "@spacebar/api/util/utility/badgeStore";

const router = Router({ mergeParams: true });

router.get("/", route({ description: "The custom badge store's payment details and your badge orders" }), async (req: Request, res: Response) => {
    const orders = await BadgeOrder.find({ where: { user_id: req.user_id }, order: { created_at: "DESC" }, take: 25 });
    res.json({ store: await badgeStoreInfo(), orders: await describeBadgeOrders(orders) });
});

router.post(
    "/",
    route({ description: "Order a custom badge paid in SOL. Body: `{ description, icon_data, tx_signature? }`. Staff approve it once the payment arrives." }),
    async (req: Request, res: Response) => {
        const order = await createBadgeOrder(req.user_id, req.body ?? {}, requestOrigin(req));
        res.status(201).json(await describeBadgeOrder(order));
    },
);

export default router;

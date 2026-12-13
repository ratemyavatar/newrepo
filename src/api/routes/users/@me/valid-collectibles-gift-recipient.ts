import { route } from "@spacebar/api/middlewares";
import { User } from "@spacebar/database";
import { Collectibles } from "@spacebar/util";
import { Request, Response, Router } from "express";

const router = Router({ mergeParams: true });

router.get("/", route({}), async (req: Request, res: Response) => {
    const recipient_id = typeof req.query.recipient_id === "string" ? req.query.recipient_id : "";
    const sku_id = typeof req.query.sku_id === "string" ? req.query.sku_id : "";
    if (!recipient_id || recipient_id === req.user_id || !(await Collectibles.product(sku_id))) return res.json({ valid: false });
    const recipient = await User.findOne({ where: { id: recipient_id }, select: { id: true, bot: true } });
    res.json({ valid: !!recipient && !recipient.bot });
});

export default router;

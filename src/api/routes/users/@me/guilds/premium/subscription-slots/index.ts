import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { syncPremium } from "@spacebar/api/util/utility/premium";
import { slotResponse } from "@spacebar/api/util/utility/guildBoosts";
import { PremiumGuildSlot } from "@spacebar/database";

const router = Router({ mergeParams: true });

router.get("/", route({}), async (req: Request, res: Response) => {
    await syncPremium(req.user_id);
    const slots = await PremiumGuildSlot.find({ where: { user_id: req.user_id }, order: { created_at: "ASC" } });
    res.json(slots.map(slotResponse));
});

export default router;

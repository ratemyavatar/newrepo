import { Request, Response, Router } from "express";
import { Not, IsNull } from "typeorm";
import { route } from "@spacebar/api/middlewares";
import { boostResponse } from "@spacebar/api/util/utility/guildBoosts";
import { PremiumGuildSlot } from "@spacebar/database";

const router = Router({ mergeParams: true });

router.get("/", route({}), async (req: Request, res: Response) => {
    const slots = await PremiumGuildSlot.find({ where: { user_id: req.user_id, guild_id: Not(IsNull()) } });
    res.json(slots.map((slot) => boostResponse(slot)));
});

export default router;

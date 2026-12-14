import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { slotResponse } from "@spacebar/api/util/utility/guildBoosts";
import { PremiumGuildSlot } from "@spacebar/database";
import { HTTPError } from "lambert-server/HTTPError";

const router = Router({ mergeParams: true });

router.post("/", route({}), async (req: Request, res: Response) => {
    const slot = await PremiumGuildSlot.findOne({ where: { id: req.params.slot_id as string, user_id: req.user_id } });
    if (!slot) throw new HTTPError("Unknown boost", 404);
    slot.canceled = false;
    await slot.save();
    res.json(slotResponse(slot));
});

export default router;

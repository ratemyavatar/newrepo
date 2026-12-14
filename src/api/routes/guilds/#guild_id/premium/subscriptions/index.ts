import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { applyBoosts, boostResponse, guildBoosts } from "@spacebar/api/util/utility/guildBoosts";
import { syncPremium } from "@spacebar/api/util/utility/premium";
import { User } from "@spacebar/database";
import { HTTPError } from "lambert-server/HTTPError";

const router = Router({ mergeParams: true });

router.get("/", route({}), async (req: Request, res: Response) => {
    res.json(await guildBoosts(req.params.guild_id as string));
});

router.put("/", route({}), async (req: Request, res: Response) => {
    const ids = (req.body as { user_premium_guild_subscription_slot_ids?: unknown })?.user_premium_guild_subscription_slot_ids;
    if (!Array.isArray(ids) || !ids.length || ids.some((id) => typeof id !== "string")) throw new HTTPError("Invalid boost slots", 400);
    await syncPremium(req.user_id);
    const slots = await applyBoosts(req.user_id, req.params.guild_id as string, ids as string[]);
    const user = await User.findOneOrFail({ where: { id: req.user_id } });
    res.status(201).json(slots.map((slot) => boostResponse(slot, user)));
});

export default router;

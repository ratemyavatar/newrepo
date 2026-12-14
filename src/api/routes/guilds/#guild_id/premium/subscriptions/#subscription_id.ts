import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { removeBoost } from "@spacebar/api/util/utility/guildBoosts";

const router = Router({ mergeParams: true });

router.delete("/", route({}), async (req: Request, res: Response) => {
    await removeBoost(req.user_id, req.params.guild_id as string, req.params.subscription_id as string);
    res.sendStatus(204);
});

export default router;

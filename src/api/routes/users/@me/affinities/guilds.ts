import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { guildAffinities } from "@spacebar/api/util/utility/affinities";

const router = Router({ mergeParams: true });

router.get("/", route({ description: "The servers you talk in most, from your messages in the last 30 days" }), async (req: Request, res: Response) => {
    res.json({ guild_affinities: await guildAffinities(req.user_id) });
});

export default router;

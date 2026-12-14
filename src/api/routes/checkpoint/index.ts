import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { checkpoint } from "@spacebar/api/util/utility/checkpoint";

const router: Router = Router({ mergeParams: true });

router.get(
    "/",
    route({ description: "Your Checkpoint for this year: your messages, servers, emojis, games and closest friend, the instance-wide stats, and the character you made." }),
    async (req: Request, res: Response) => {
        res.json(await checkpoint(req.user_id));
    },
);

export default router;

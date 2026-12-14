import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { achievementUnreadState } from "@spacebar/api/util/utility/orbAchievements";

const router: Router = Router({ mergeParams: true });

router.post("/", route({ description: "Marks new Orb challenges as seen." }), async (req: Request, res: Response) => {
    res.json(await achievementUnreadState(req.user_id));
});

export default router;

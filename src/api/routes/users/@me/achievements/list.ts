import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { listOrbAchievements } from "@spacebar/api/util/utility/orbAchievements";

const router: Router = Router({ mergeParams: true });

router.get("/", route({ description: "The Orb challenges in your Orb wallet, with whether each one is done or claimed." }), async (req: Request, res: Response) => {
    res.json(await listOrbAchievements(req.user_id));
});

export default router;

import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { claimOrbAchievement } from "@spacebar/api/util/utility/orbAchievements";
import { orbBalance } from "@spacebar/api/util/utility/quests";

const router: Router = Router({ mergeParams: true });

router.post("/", route({ description: "Claims the Orbs for a finished Orb challenge. Claiming twice gives the Orbs once." }), async (req: Request, res: Response) => {
    res.json(await claimOrbAchievement(req.user_id, req.params.achievement_id as string, () => orbBalance(req.user_id)));
});

export default router;

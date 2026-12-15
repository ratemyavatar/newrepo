import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { userAffinitiesV2 } from "@spacebar/api/util/utility/affinities";

const router = Router({ mergeParams: true });

router.get("/", route({ description: "The people you talk to most, ranked, from your DMs in the last 30 days and your friends" }), async (req: Request, res: Response) => {
    res.json({ user_affinities: await userAffinitiesV2(req.user_id) });
});

export default router;

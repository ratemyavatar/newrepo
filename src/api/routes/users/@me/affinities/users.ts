import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { userAffinitiesV1 } from "@spacebar/api/util/utility/affinities";

const router = Router({ mergeParams: true });

router.get("/", route({ description: "The people you talk to most, from your DMs in the last 30 days and your friends" }), async (req: Request, res: Response) => {
    res.json({ user_affinities: await userAffinitiesV1(req.user_id), inverse_user_affinities: [] });
});

export default router;

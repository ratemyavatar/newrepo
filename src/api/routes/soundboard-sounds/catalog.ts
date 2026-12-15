import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { DEFAULT_SOUNDBOARD_SOUNDS } from "@spacebar/api/util";

const router = Router({ mergeParams: true });

router.get("/", route({ description: "The built-in soundboard sounds everyone can play. There are no premium sounds.", responses: { 200: {} } }), (req: Request, res: Response) => {
    res.json({ default_sounds: DEFAULT_SOUNDBOARD_SOUNDS, premium_sounds: [] });
});

export default router;

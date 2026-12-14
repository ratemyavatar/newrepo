import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { resetCheckpoint } from "@spacebar/api/util/utility/checkpoint";

const router: Router = Router({ mergeParams: true });

router.delete("/", route({ description: "Clears your Checkpoint character so you can make it again.", responses: { 204: {} } }), async (req: Request, res: Response) => {
    await resetCheckpoint(req.user_id);
    res.sendStatus(204);
});

export default router;

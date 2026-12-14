import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { completeCheckpoint } from "@spacebar/api/util/utility/checkpoint";

const router: Router = Router({ mergeParams: true });

router.post("/", route({ description: "Saves the character you made in Checkpoint.", responses: { 204: {} } }), async (req: Request, res: Response) => {
    await completeCheckpoint(req.user_id, req.body);
    res.sendStatus(204);
});

export default router;

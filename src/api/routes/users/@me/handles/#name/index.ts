import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { handlesOverview, releaseHandle } from "@spacebar/api/util/utility/handles";

const router = Router({ mergeParams: true });

router.delete("/", route({ description: "Give up one of your handles. Anyone can claim it afterwards" }), async (req: Request, res: Response) => {
    await releaseHandle(req.user_id, req.params.name);
    res.json(await handlesOverview(req.user_id));
});

export default router;

import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { lookupHandle } from "@spacebar/api/util/utility/handles";

const router = Router({ mergeParams: true });

router.get("/", route({ description: "Whether a handle can be claimed, who owns it and whether it's for sale" }), async (req: Request, res: Response) => {
    res.json(await lookupHandle(req.params.name, req.user_id));
});

export default router;

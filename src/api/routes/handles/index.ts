import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { listMarket } from "@spacebar/api/util/utility/handles";

const router = Router({ mergeParams: true });

router.get("/", route({ description: "Handles for sale, newest first. Query: `q` to search, `limit` up to 100" }), async (req: Request, res: Response) => {
    res.json({ listings: await listMarket(req.query) });
});

export default router;

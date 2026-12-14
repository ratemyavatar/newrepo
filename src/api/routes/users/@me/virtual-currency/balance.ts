import { route } from "@spacebar/api/middlewares";
import { orbBalance } from "@spacebar/api/util";
import { Request, Response, Router } from "express";

const router = Router({ mergeParams: true });

router.get("/", route({}), async (req: Request, res: Response) => {
    res.json({ balance: await orbBalance(req.user_id) });
});

export default router;

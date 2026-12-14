import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { resolveGiftCode } from "@spacebar/api/util/utility/gifts";

const router = Router({ mergeParams: true });

router.get("/", route({}), async (req: Request, res: Response) => {
    res.json(await resolveGiftCode(req.params.code as string, req.query.with_subscription_plan !== "false"));
});

export default router;

import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { redeemGiftCode } from "@spacebar/api/util/utility/gifts";

const router = Router({ mergeParams: true });

router.post("/", route({}), async (req: Request, res: Response) => {
    res.json(await redeemGiftCode(req.params.code as string, req.user_id));
});

export default router;

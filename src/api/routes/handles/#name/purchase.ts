import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { describeTrades, purchaseHandle } from "@spacebar/api/util/utility/handles";

const router = Router({ mergeParams: true });

router.post(
    "/",
    route({ description: "Tell the owner you paid for their listed handle. Body: `{ tx_hash? }`. The handle is yours once they confirm the payment" }),
    async (req: Request, res: Response) => {
        const trade = await purchaseHandle(req.user_id, req.params.name, req.body ?? {});
        res.status(201).json((await describeTrades([trade]))[0]);
    },
);

export default router;

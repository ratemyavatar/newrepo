import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { describeTrades, respondToTrade } from "@spacebar/api/util/utility/handles";

const router = Router({ mergeParams: true });

router.post(
    "/",
    route({
        description:
            'Answer a handle offer. Body: `{ action: "accept" | "decline" | "cancel" }`. The owner accepts or declines, and accepting hands the handle over. The person who made the offer can cancel it',
    }),
    async (req: Request, res: Response) => {
        const trade = await respondToTrade(req.user_id, req.params.trade_id as string, req.body?.action);
        res.json((await describeTrades([trade]))[0]);
    },
);

export default router;

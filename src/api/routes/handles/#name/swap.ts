import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { describeTrades, offerSwap } from "@spacebar/api/util/utility/handles";

const router = Router({ mergeParams: true });

router.post("/", route({ description: "Offer one of your handles in exchange for this one. Body: `{ offer }`" }), async (req: Request, res: Response) => {
    const trade = await offerSwap(req.user_id, req.params.name, req.body ?? {});
    res.status(201).json((await describeTrades([trade]))[0]);
});

export default router;

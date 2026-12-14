import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { claimHandle, handlesOverview } from "@spacebar/api/util/utility/handles";

const router = Router({ mergeParams: true });

router.get("/", route({ description: "Your wallets, your handles and the offers made to you or by you" }), async (req: Request, res: Response) => {
    res.json(await handlesOverview(req.user_id));
});

router.post("/", route({ description: "Claim a handle nobody owns. Body: `{ name }`" }), async (req: Request, res: Response) => {
    await claimHandle(req.user_id, req.body?.name);
    res.status(201).json(await handlesOverview(req.user_id));
});

export default router;

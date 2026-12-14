import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { handlesOverview, removeWallet, setWallet } from "@spacebar/api/util/utility/handles";

const router = Router({ mergeParams: true });

router.put("/", route({ description: "Add or change your wallet address for a currency. Body: `{ address }`" }), async (req: Request, res: Response) => {
    await setWallet(req.user_id, req.params.currency, req.body?.address);
    res.json(await handlesOverview(req.user_id));
});

router.delete("/", route({ description: "Remove a wallet. Handles listed in that currency come off the market" }), async (req: Request, res: Response) => {
    await removeWallet(req.user_id, req.params.currency);
    res.json(await handlesOverview(req.user_id));
});

export default router;

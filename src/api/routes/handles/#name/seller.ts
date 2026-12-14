import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { sellerWallet } from "@spacebar/api/util/utility/handles";

const router = Router({ mergeParams: true });

router.get(
    "/",
    route({ description: "Where to send the payment for a handle that's for sale: the price and the seller's wallet address" }),
    async (req: Request, res: Response) => {
        res.json(await sellerWallet(req.params.name));
    },
);

export default router;

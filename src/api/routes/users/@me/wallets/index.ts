import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { CryptoWallet } from "@spacebar/database";
import { describeCurrencies } from "@spacebar/api/util/utility/handles";

const router = Router({ mergeParams: true });

router.get("/", route({ description: "The crypto wallets you've added, and the currencies you can add" }), async (req: Request, res: Response) => {
    const wallets = await CryptoWallet.find({ where: { user_id: req.user_id }, order: { created_at: "ASC" } });
    res.json({
        currencies: describeCurrencies(),
        wallets: wallets.map((wallet) => ({ currency: wallet.currency, address: wallet.address, created_at: wallet.created_at.toISOString() })),
    });
});

export default router;

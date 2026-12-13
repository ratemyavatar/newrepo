import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";

const router = Router({ mergeParams: true });

router.get("/", route({}), (req: Request, res: Response) => {
    res.json({ sku_price_map: {}, pricing_result_id_map: {}, reward_result_id_map: {}, offer_result_id_map: {} });
});

export default router;

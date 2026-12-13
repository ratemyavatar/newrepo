import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { Collectibles } from "@spacebar/util";

const router = Router({ mergeParams: true });

router.get("/", route({}), async (req: Request, res: Response) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 100);
    const categories = await Collectibles.categories();
    const skuIds = categories.flatMap((category) => category.products.map((product) => product.sku_id));
    res.json({ recommended_items: [...new Set(skuIds)].slice(0, limit).map((sku_id) => ({ sku_id })) });
});

export default router;

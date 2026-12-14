import { route } from "@spacebar/api/middlewares";
import { storefrontProductsForSkus } from "@spacebar/api/util/utility/storefrontProducts";
import { Request, Response, Router } from "express";
import { HTTPError } from "lambert-server/HTTPError";

const router = Router({ mergeParams: true });

router.get("/", route({}), async (req: Request, res: Response) => {
    const [product] = await storefrontProductsForSkus([String(req.params.sku_id)]);
    if (!product) throw new HTTPError("Unknown SKU", 404);
    res.json(product);
});

export default router;

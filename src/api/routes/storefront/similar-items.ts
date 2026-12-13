import { route } from "@spacebar/api/middlewares";
import { Collectibles } from "@spacebar/util";
import { randomUUID } from "node:crypto";
import { Request, Response, Router } from "express";

const router = Router({ mergeParams: true });

router.get("/", route({}), async (req: Request, res: Response) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 24, 1), 100);
    const seeds = new Set([req.query.seed_sku_ids].flat().filter((x): x is string => typeof x === "string"));
    const hydrate = req.query.hydrate === "true";
    const categories = await Collectibles.categories();
    const related = categories.filter((category) => category.products.some((product) => seeds.has(product.sku_id)));
    const picked = new Map<string, (typeof categories)[number]["products"][number]>();
    for (const category of [...related, ...categories])
        for (const product of category.products) {
            if (picked.size >= limit) break;
            if (!seeds.has(product.sku_id) && !picked.has(product.sku_id)) picked.set(product.sku_id, product);
        }
    res.json({
        recommended_items: [...picked.values()].map((product) => (hydrate ? { sku_id: product.sku_id, product } : { sku_id: product.sku_id })),
        request_id: randomUUID(),
    });
});

export default router;

import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";

const router = Router({ mergeParams: true });

router.get("/", route({}), (req: Request, res: Response) => {
    res.json({ skus: [], skus_to_user_and_reason: {}, applications: [], storefront_pricing: null });
});

export default router;

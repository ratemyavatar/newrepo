import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";

const router = Router({ mergeParams: true });

router.get("/", route({}), (req: Request, res: Response) => {
    const now = new Date().toISOString();
    res.json({
        collection_id: null,
        starts_at: now,
        ends_at: now,
        promotions: [],
        help_center_article_id: null,
    });
});

export default router;

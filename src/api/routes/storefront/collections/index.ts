import { route } from "@spacebar/api/middlewares";
import { storefrontCollections } from "@spacebar/api/util/utility/storefrontProducts";
import { Request, Response, Router } from "express";

const MAX_COLLECTIONS = 50;
const SNOWFLAKE = /^\d{1,20}$/;

const router = Router({ mergeParams: true });

router.get("/", route({}), async (req: Request, res: Response) => {
    const raw = req.query.collection_ids;
    const ids = (Array.isArray(raw) ? raw : [raw])
        .flatMap((value) => String(value ?? "").split(","))
        .filter((id) => SNOWFLAKE.test(id))
        .slice(0, MAX_COLLECTIONS);
    res.json({ collections: await storefrontCollections(ids) });
});

export default router;

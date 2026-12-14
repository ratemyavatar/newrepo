import { route } from "@spacebar/api/middlewares";
import { storefrontCollections } from "@spacebar/api/util/utility/storefrontProducts";
import { Request, Response, Router } from "express";
import { HTTPError } from "lambert-server/HTTPError";

const router = Router({ mergeParams: true });

router.get("/", route({}), async (req: Request, res: Response) => {
    const [collection] = await storefrontCollections([String(req.params.collection_id)]);
    if (!collection) throw new HTTPError("Unknown collection", 404);
    res.json(collection);
});

export default router;

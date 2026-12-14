import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { handlesOverview, listHandle, unlistHandle } from "@spacebar/api/util/utility/handles";

const router = Router({ mergeParams: true });

router.put(
    "/",
    route({ description: "Put one of your handles up for sale. Body: `{ price, currency }`. You need a wallet for that currency" }),
    async (req: Request, res: Response) => {
        await listHandle(req.user_id, req.params.name, req.body ?? {});
        res.json(await handlesOverview(req.user_id));
    },
);

router.delete("/", route({ description: "Take one of your handles off the market" }), async (req: Request, res: Response) => {
    await unlistHandle(req.user_id, req.params.name);
    res.json(await handlesOverview(req.user_id));
});

export default router;

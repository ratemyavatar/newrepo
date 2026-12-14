import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { handlesOverview, useHandle } from "@spacebar/api/util/utility/handles";

const router = Router({ mergeParams: true });

router.put(
    "/",
    route({ description: "Use one of your handles as your username. Body: `{ name }`, or `{ name: null }` to go back to your original username" }),
    async (req: Request, res: Response) => {
        await useHandle(req.user_id, req.body?.name ?? null);
        res.json(await handlesOverview(req.user_id));
    },
);

export default router;

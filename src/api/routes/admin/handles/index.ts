import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { adminListHandles } from "@spacebar/api/util/utility/handles";

const router = Router({ mergeParams: true });

router.get(
    "/",
    route({ right: "OPERATOR", spacebarOnly: true, description: "Every claimed handle, newest first, with the latest trades. Query: `q`, `limit`, `offset`" }),
    async (req: Request, res: Response) => {
        res.json(await adminListHandles(req.query));
    },
);

export default router;

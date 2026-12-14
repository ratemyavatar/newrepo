import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";

const router: Router = Router({ mergeParams: true });

router.post(
    "/",
    route({
        description: "Marks a badge's new tier as seen. Badges here never show as unseen, so there is nothing to store.",
        responses: { 204: {} },
    }),
    (req: Request, res: Response) => {
        res.sendStatus(204);
    },
);

export default router;

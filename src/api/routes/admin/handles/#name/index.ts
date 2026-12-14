import { Request, Response, Router } from "express";
import { HTTPError } from "lambert-server/HTTPError";
import { route } from "@spacebar/api/middlewares";
import { adminGiveHandle, adminTakeHandle } from "@spacebar/api/util/utility/handles";

const router = Router({ mergeParams: true });

router.post(
    "/",
    route({
        right: "OPERATOR",
        spacebarOnly: true,
        description: 'Take a handle back or give it to someone. Body: `{ action: "take" }` or `{ action: "give", user_id }`. The owner is told by the official account',
    }),
    async (req: Request, res: Response) => {
        const { action, user_id } = (req.body ?? {}) as { action?: unknown; user_id?: unknown };
        if (action === "take") await adminTakeHandle(req.params.name);
        else if (action === "give") await adminGiveHandle(req.params.name, user_id);
        else throw new HTTPError("action must be take or give", 400);
        res.sendStatus(204);
    },
);

export default router;

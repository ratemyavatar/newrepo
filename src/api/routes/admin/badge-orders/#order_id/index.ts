import { Request, Response, Router } from "express";
import { HTTPError } from "lambert-server/HTTPError";
import { route } from "@spacebar/api/middlewares";
import { describeBadgeOrder, reviewBadgeOrder } from "@spacebar/api/util/utility/badgeStore";

const router = Router({ mergeParams: true });

router.post(
    "/",
    route({
        right: "OPERATOR",
        spacebarOnly: true,
        description: 'Approve or reject a custom badge order. Body: `{ action: "approve" | "reject", note?: string }`. Approving makes the badge and gives it to the buyer.',
    }),
    async (req: Request, res: Response) => {
        const { action, note } = (req.body ?? {}) as { action?: unknown; note?: unknown };
        if (action !== "approve" && action !== "reject") throw new HTTPError("action must be approve or reject", 400);
        if (note != null && (typeof note !== "string" || note.length > 1000)) throw new HTTPError("note must be text of at most 1000 characters", 400);
        const order = await reviewBadgeOrder(req.params.order_id as string, req.user_id, action, note as string | null);
        res.json(await describeBadgeOrder(order));
    },
);

export default router;

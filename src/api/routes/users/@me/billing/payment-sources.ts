import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { User } from "@spacebar/database";
import { FREE_PAYMENT_SOURCE_ID, freePaymentSource } from "@spacebar/api/util/utility/premium";
import { HTTPError } from "lambert-server/HTTPError";

const router = Router({ mergeParams: true });

const source = async (req: Request) => {
    const user = await User.findOne({ where: { id: req.user_id }, select: { id: true, username: true, global_name: true } });
    return freePaymentSource(user?.global_name || user?.username || "Free");
};

router.get("/", route({}), async (req: Request, res: Response) => {
    res.json([await source(req)]);
});

router.post("/", route({}), async (req: Request, res: Response) => {
    res.json(await source(req));
});

router.get("/:payment_source_id", route({}), async (req: Request, res: Response) => {
    if (req.params.payment_source_id !== FREE_PAYMENT_SOURCE_ID) throw new HTTPError("Unknown Payment Source", 404);
    res.json(await source(req));
});

router.patch("/:payment_source_id", route({}), async (req: Request, res: Response) => {
    res.json(await source(req));
});

router.delete("/:payment_source_id", route({}), (req: Request, res: Response) => {
    res.sendStatus(204);
});

export default router;

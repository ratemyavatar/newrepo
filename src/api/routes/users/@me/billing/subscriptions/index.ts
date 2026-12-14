import { Request, Response, Router } from "express";
import { HTTPError } from "lambert-server/HTTPError";
import { route } from "@spacebar/api/middlewares";
import { User } from "@spacebar/database";
import { emitEvent } from "@spacebar/util";
import { findPlan, startSubscription, subscriptionResponse, syncPremium } from "@spacebar/api/util/utility/premium";

const router: Router = Router({ mergeParams: true });

router.get("/", route({}), async (req: Request, res: Response) => {
    const subs = await syncPremium(req.user_id);
    res.json(subs.filter((sub) => sub.status !== 4).map(subscriptionResponse));
});

export const announcePremium = async (user_id: string) => {
    const user = await User.findOneOrFail({ where: { id: user_id } });
    await emitEvent({ event: "USER_UPDATE", user_id, data: user.toPrivateUser() });
};

router.post("/", route({}), async (req: Request, res: Response) => {
    const body = req.body as { items?: { plan_id?: string }[]; plan_id?: string };
    const plan_id = body.items?.[0]?.plan_id ?? body.plan_id;
    if (!plan_id || !findPlan(plan_id)?.premium_type) throw new HTTPError("Invalid subscription plan", 400);
    const sub = await startSubscription(req.user_id, plan_id);
    if (!sub) throw new HTTPError("Invalid subscription plan", 400);
    await announcePremium(req.user_id);
    res.json(subscriptionResponse(sub));
});

export default router;

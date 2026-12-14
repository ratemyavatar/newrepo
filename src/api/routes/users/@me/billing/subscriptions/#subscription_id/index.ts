import { Request, Response, Router } from "express";
import { HTTPError } from "lambert-server/HTTPError";
import { route } from "@spacebar/api/middlewares";
import { PremiumSubscription } from "@spacebar/database";
import { addPeriod, findPlan, isBoostPlan, SUBSCRIPTION_STATUS, subscriptionResponse, syncPremium } from "@spacebar/api/util/utility/premium";
import { announcePremium, boostQuantity } from "../index";

const router: Router = Router({ mergeParams: true });

const load = async (req: Request) => {
    await syncPremium(req.user_id);
    const sub = await PremiumSubscription.findOne({ where: { id: req.params.subscription_id as string, user_id: req.user_id } });
    if (!sub) throw new HTTPError("Unknown Subscription", 404);
    return sub;
};

router.get("/", route({}), async (req: Request, res: Response) => {
    res.json(subscriptionResponse(await load(req)));
});

router.patch("/", route({}), async (req: Request, res: Response) => {
    const sub = await load(req);
    const body = req.body as { status?: number; items?: { plan_id?: string; quantity?: number }[] | null };
    const plan_id = body.items?.find((item) => item.plan_id && !isBoostPlan(item.plan_id))?.plan_id;
    if (body.items) {
        const boosts = boostQuantity(body.items) ?? 0;
        if (isBoostPlan(sub.plan_id) && boosts === 0) {
            sub.status = SUBSCRIPTION_STATUS.CANCELED;
            sub.canceled_at = new Date();
        } else sub.boost_quantity = boosts;
    }
    if (plan_id && plan_id !== sub.plan_id) {
        const plan = findPlan(plan_id);
        if (!plan?.premium_type) throw new HTTPError("Invalid subscription plan", 400);
        const now = new Date();
        sub.plan_id = plan.id;
        sub.current_period_start = now;
        sub.current_period_end = addPeriod(now, plan);
        sub.status = SUBSCRIPTION_STATUS.ACTIVE;
        sub.canceled_at = null;
    }
    if (body.status === SUBSCRIPTION_STATUS.CANCELED && sub.status === SUBSCRIPTION_STATUS.ACTIVE) {
        sub.status = SUBSCRIPTION_STATUS.CANCELED;
        sub.canceled_at = new Date();
    } else if (body.status === SUBSCRIPTION_STATUS.ACTIVE && sub.status === SUBSCRIPTION_STATUS.CANCELED) {
        sub.status = SUBSCRIPTION_STATUS.ACTIVE;
        sub.canceled_at = null;
    }
    await sub.save();
    await syncPremium(req.user_id);
    await announcePremium(req.user_id);
    res.json(subscriptionResponse(sub));
});

router.delete("/", route({}), async (req: Request, res: Response) => {
    const sub = await load(req);
    sub.status = SUBSCRIPTION_STATUS.CANCELED;
    sub.canceled_at = new Date();
    await sub.save();
    await announcePremium(req.user_id);
    res.sendStatus(204);
});

export default router;

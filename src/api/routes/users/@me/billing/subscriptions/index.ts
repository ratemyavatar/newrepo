import { Request, Response, Router } from "express";
import { HTTPError } from "lambert-server/HTTPError";
import { route } from "@spacebar/api/middlewares";
import { User } from "@spacebar/database";
import { emitEvent } from "@spacebar/util";
import { findPlan, isBoostPlan, startBoostSubscription, startSubscription, subscriptionResponse, syncPremium } from "@spacebar/api/util/utility/premium";
import { MAX_EXTRA_BOOSTS } from "@spacebar/api/util/utility/guildBoosts";

const router: Router = Router({ mergeParams: true });

router.get("/", route({}), async (req: Request, res: Response) => {
    const subs = await syncPremium(req.user_id);
    res.json(subs.filter((sub) => sub.status !== 4).map(subscriptionResponse));
});

export const announcePremium = async (user_id: string) => {
    const user = await User.findOneOrFail({ where: { id: user_id } });
    await emitEvent({ event: "USER_UPDATE", user_id, data: user.toPrivateUser() });
};

export const boostQuantity = (items: { plan_id?: string; quantity?: number }[] | null | undefined) => {
    const item = items?.find((entry) => entry.plan_id && isBoostPlan(entry.plan_id));
    if (!item) return null;
    const quantity = Math.floor(Number(item.quantity ?? 1));
    if (!Number.isFinite(quantity) || quantity < 0 || quantity > MAX_EXTRA_BOOSTS) throw new HTTPError("Invalid boost quantity", 400);
    return quantity;
};

router.post("/", route({}), async (req: Request, res: Response) => {
    const body = req.body as { items?: { plan_id?: string; quantity?: number }[]; plan_id?: string };
    const items = body.items ?? (body.plan_id ? [{ plan_id: body.plan_id }] : []);
    const premiumPlan = items.find((item) => item.plan_id && findPlan(item.plan_id)?.premium_type)?.plan_id;
    const boosts = boostQuantity(items);
    let sub;
    if (premiumPlan) {
        sub = await startSubscription(req.user_id, premiumPlan);
        if (sub && boosts !== null) {
            sub.boost_quantity = boosts;
            await sub.save();
            await syncPremium(req.user_id);
        }
    } else if (boosts) {
        const boostPlan = items.find((item) => item.plan_id && isBoostPlan(item.plan_id))!.plan_id!;
        sub = await startBoostSubscription(req.user_id, boostPlan, boosts);
    }
    if (!sub) throw new HTTPError("Invalid subscription plan", 400);
    await announcePremium(req.user_id);
    res.json(subscriptionResponse(sub));
});

export default router;

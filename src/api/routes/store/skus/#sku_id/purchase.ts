import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { DiscordApiErrors } from "@spacebar/util";
import { grantCollectible } from "@spacebar/api/util";
import { assertGiftable, assertGiftRecipient, createGiftCode, deliverGift, giftPurchasePreview } from "@spacebar/api/util/utility/gifts";
import { findPlan, PREMIUM_PLANS, startSubscription } from "@spacebar/api/util/utility/premium";
import { announcePremium } from "../../../users/@me/billing/subscriptions";

const router = Router({ mergeParams: true });

const queryValue = (value: unknown) => (typeof value === "string" && value ? value : undefined);

router.get("/", route({}), async (req: Request, res: Response) => {
    const sku_id = req.params.sku_id as string;
    const plan_id = queryValue(req.query.sku_subscription_plan_id);
    await assertGiftable(sku_id, plan_id);
    res.json(giftPurchasePreview(sku_id, plan_id));
});

router.post("/", route({}), async (req: Request, res: Response) => {
    const sku_id = req.params.sku_id as string;
    const body = req.body as {
        gift?: boolean;
        sku_subscription_plan_id?: string | null;
        gift_style?: number | null;
        gift_info_options?: { gift_style?: number | null; recipient_id?: string | null; custom_message?: string | null };
    };
    const plan_id = body.sku_subscription_plan_id || undefined;
    if (body.gift) {
        const options = body.gift_info_options ?? {};
        const recipient_id = typeof options.recipient_id === "string" ? options.recipient_id : null;
        if (recipient_id) await assertGiftRecipient(req.user_id, recipient_id);
        const gift = await createGiftCode(req.user_id, sku_id, plan_id, options.gift_style ?? body.gift_style);
        if (recipient_id) await deliverGift(gift, recipient_id, `${req.protocol}://${req.get("host")}`, options.custom_message);
        return res.json({ gift_code: gift.code, entitlements: [], library_applications: [], applied_user_discounts: {} });
    }
    const plan = plan_id ? findPlan(plan_id) : PREMIUM_PLANS.find((item) => item.sku_id === sku_id && item.premium_type);
    if (plan) {
        if (plan.sku_id !== sku_id || !(await startSubscription(req.user_id, plan.id))) throw DiscordApiErrors.INVALID_SKU;
        await announcePremium(req.user_id);
    } else await grantCollectible(req.user_id, sku_id);
    res.json({ entitlements: [], library_applications: [], applied_user_discounts: {} });
});

export default router;

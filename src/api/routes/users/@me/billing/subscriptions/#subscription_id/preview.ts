import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { PremiumSubscription } from "@spacebar/database";
import { invoicePreview } from "@spacebar/api/util/utility/premiumInvoice";

const router: Router = Router({ mergeParams: true });

const preview = async (req: Request, res: Response) => {
    const sub = await PremiumSubscription.findOne({ where: { id: req.params.subscription_id as string, user_id: req.user_id } });
    const body = (req.body ?? {}) as { items?: { plan_id?: string }[] };
    res.json(invoicePreview(body.items?.length ? body.items : (sub?.plan_id ?? ""), sub?.current_period_end ?? new Date()));
};

router.get("/", route({}), preview);
router.patch("/", route({}), preview);
router.post("/", route({}), preview);

export default router;

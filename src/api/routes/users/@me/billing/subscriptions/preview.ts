import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { invoicePreview } from "@spacebar/api/util/utility/premiumInvoice";

const router: Router = Router({ mergeParams: true });

router.post("/", route({}), (req: Request, res: Response) => {
    const body = req.body as { items?: { plan_id?: string }[] };
    res.json(invoicePreview(body.items?.[0]?.plan_id ?? ""));
});

export default router;

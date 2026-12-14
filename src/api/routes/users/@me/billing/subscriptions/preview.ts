import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { invoicePreview } from "@spacebar/api/util/utility/premiumInvoice";

const router: Router = Router({ mergeParams: true });

router.post("/", route({}), (req: Request, res: Response) => {
    const body = req.body as { items?: { plan_id?: string; quantity?: number }[] };
    res.json(invoicePreview(body.items ?? []));
});

export default router;

import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { plansForSku } from "@spacebar/api/util/utility/premium";

const router: Router = Router({ mergeParams: true });

router.get("/", route({}), (req: Request, res: Response) => {
    const { sku_id } = req.params as { [key: string]: string };
    res.json(plansForSku(sku_id));
});

export default router;

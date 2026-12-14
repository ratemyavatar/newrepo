import { Router, Response, Request } from "express";
import { route } from "@spacebar/api/middlewares";
import { giftCodeResponse, listGiftableEntitlements, listGiftCodes, reissueGiftCode, revokeGiftCode } from "@spacebar/api/util/utility/gifts";

const router = Router({ mergeParams: true });

const queryValue = (value: unknown) => (typeof value === "string" && value ? value : undefined);

router.get("/", route({}), (req: Request, res: Response) => {
    res.json([]);
});

router.get("/gifts", route({}), async (req: Request, res: Response) => {
    res.json(await listGiftableEntitlements(req.user_id));
});

router.get("/gift-codes", route({}), async (req: Request, res: Response) => {
    res.json(await listGiftCodes(req.user_id, queryValue(req.query.sku_id), queryValue(req.query.subscription_plan_id)));
});

router.post("/gift-codes", route({}), async (req: Request, res: Response) => {
    const body = req.body as { sku_id?: string; subscription_plan_id?: string | null; gift_style?: number | null };
    const gift = await reissueGiftCode(req.user_id, String(body.sku_id ?? ""), body.subscription_plan_id, body.gift_style);
    res.json(await giftCodeResponse(gift));
});

router.delete("/gift-codes/:code", route({}), async (req: Request, res: Response) => {
    await revokeGiftCode(req.user_id, req.params.code as string);
    res.sendStatus(204);
});

export default router;

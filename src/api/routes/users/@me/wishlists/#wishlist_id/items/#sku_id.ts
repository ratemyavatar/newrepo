import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { WishlistItem } from "@spacebar/database";
import { DiscordApiErrors } from "@spacebar/util";
import { assertOwnWishlist, renumberWishlist, wishlistResponse } from "@spacebar/api/util/utility/wishlist";

const router = Router({ mergeParams: true });

const ordered = async (userId: string) => (await WishlistItem.find({ where: { user_id: userId }, order: { position: "ASC", added_at: "ASC" } })).map((row) => row.sku_id);

router.delete("/", route({}), async (req: Request, res: Response) => {
    assertOwnWishlist(req.user_id, req.params.wishlist_id as string);
    await WishlistItem.delete({ user_id: req.user_id, sku_id: req.params.sku_id as string });
    await renumberWishlist(req.user_id, await ordered(req.user_id));
    res.json(await wishlistResponse(req.user_id));
});

router.patch("/", route({}), async (req: Request, res: Response) => {
    assertOwnWishlist(req.user_id, req.params.wishlist_id as string);
    const sku_id = req.params.sku_id as string;
    const skus = await ordered(req.user_id);
    if (!skus.includes(sku_id)) throw DiscordApiErrors.UNKNOWN_SKU;
    const rest = skus.filter((id) => id !== sku_id);
    const previous = typeof req.body?.previous_sku_id === "string" ? rest.indexOf(req.body.previous_sku_id) : -1;
    const next = typeof req.body?.next_sku_id === "string" ? rest.indexOf(req.body.next_sku_id) : -1;
    const at = previous >= 0 ? previous + 1 : next >= 0 ? next : 0;
    rest.splice(at, 0, sku_id);
    await renumberWishlist(req.user_id, rest);
    res.json(await wishlistResponse(req.user_id));
});

export default router;

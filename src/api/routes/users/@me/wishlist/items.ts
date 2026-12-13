import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { WishlistItem, WishlistSettings } from "@spacebar/database";
import { Collectibles, DiscordApiErrors, FieldErrors } from "@spacebar/util";
import { renumberWishlist, wishlistResponse, WISHLIST_PUBLIC } from "@spacebar/api/util/utility/wishlist";

const router = Router({ mergeParams: true });

router.post("/", route({}), async (req: Request, res: Response) => {
    const sku_id = req.body?.sku_id;
    if (typeof sku_id !== "string" || !/^\d{1,20}$/.test(sku_id)) throw FieldErrors({ sku_id: { code: "BASE_TYPE_BAD_FORMAT", message: "SKU ID must be a snowflake" } });
    if (!(await Collectibles.product(sku_id))) throw DiscordApiErrors.UNKNOWN_SKU;

    const existing = await WishlistItem.find({ where: { user_id: req.user_id }, order: { position: "ASC", added_at: "ASC" } });
    if (!existing.some((row) => row.sku_id === sku_id)) {
        await WishlistItem.create({ user_id: req.user_id, sku_id, position: 0 }).save();
        await renumberWishlist(req.user_id, [sku_id, ...existing.map((row) => row.sku_id)]);
    }
    if (!(await WishlistSettings.count({ where: { user_id: req.user_id } }))) await WishlistSettings.create({ user_id: req.user_id, visibility: WISHLIST_PUBLIC }).save();
    res.json(await wishlistResponse(req.user_id));
});

export default router;

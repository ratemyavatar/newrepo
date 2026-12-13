import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { WishlistSettings } from "@spacebar/database";
import { FieldErrors } from "@spacebar/util";
import { assertOwnWishlist, wishlistResponse, WISHLIST_PRIVATE, WISHLIST_PUBLIC } from "@spacebar/api/util/utility/wishlist";

const router = Router({ mergeParams: true });

router.patch("/", route({}), async (req: Request, res: Response) => {
    assertOwnWishlist(req.user_id, req.params.wishlist_id as string);
    const visibility = req.body?.visibility;
    if (visibility !== WISHLIST_PRIVATE && visibility !== WISHLIST_PUBLIC) throw FieldErrors({ visibility: { code: "BASE_TYPE_CHOICES", message: "Visibility must be 0 or 1" } });
    const settings = (await WishlistSettings.findOne({ where: { user_id: req.user_id } })) ?? WishlistSettings.create({ user_id: req.user_id });
    settings.visibility = visibility;
    await settings.save();
    res.json(await wishlistResponse(req.user_id));
});

export default router;

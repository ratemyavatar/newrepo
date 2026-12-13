import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { assertWishlistReadable, wishlistResponse } from "@spacebar/api/util/utility/wishlist";

const router = Router({ mergeParams: true });

router.get("/", route({}), async (req: Request, res: Response) => {
    const ownerId = req.params.wishlist_id as string;
    await assertWishlistReadable(req.user_id, ownerId);
    res.json(await wishlistResponse(ownerId));
});

export default router;

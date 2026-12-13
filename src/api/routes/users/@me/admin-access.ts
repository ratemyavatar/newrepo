import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { ADMIN_PANEL_RIGHTS } from "@spacebar/api/util";

const router = Router({ mergeParams: true });

router.get("/", route({}), (req: Request, res: Response) => {
    res.set("Cache-Control", "no-store").json({ admin: req.rights.any([...ADMIN_PANEL_RIGHTS]) });
});

export default router;

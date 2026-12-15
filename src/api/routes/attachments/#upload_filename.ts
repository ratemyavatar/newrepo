import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { cancelCloudUpload } from "@spacebar/api/util/handlers/CloudUploadCancel";

const router = Router({ mergeParams: true });

router.delete(
    "/",
    route({
        description: "Cancels an upload you made but haven't sent yet.",
        responses: { 204: {}, 404: {} },
    }),
    async (req: Request, res: Response) => {
        await cancelCloudUpload(String(req.params.upload_filename ?? ""), req.user_id);
        res.sendStatus(204);
    },
);

export default router;

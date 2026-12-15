import { CloudAttachment } from "@spacebar/database";
import { deleteFile } from "@spacebar/util";
import { HTTPError } from "lambert-server/HTTPError";

export async function cancelCloudUpload(uploadFilename: string, userId: string) {
    const parts = uploadFilename.split("/");
    if (parts.length !== 4 || parts.some((part) => !part || part === "." || part === "..") || !/^\d+$/.test(userId)) throw new HTTPError("Unknown attachment", 404);
    const upload = await CloudAttachment.findOne({ where: { uploadFilename, userId } });
    if (!upload) throw new HTTPError("Unknown attachment", 404);
    await deleteFile(`/attachments/${parts.map(encodeURIComponent).join("/")}`);
}

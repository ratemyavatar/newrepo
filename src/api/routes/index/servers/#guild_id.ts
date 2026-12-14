import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { serverWebPageResponse, webPagePublished } from "@spacebar/api/util/utility/serverWebPage";
import { Guild } from "@spacebar/database";
import { DiscordApiErrors, getPermission, requestOrigin } from "@spacebar/util";

const router = Router({ mergeParams: true });

router.get("/", route({}), async (req: Request, res: Response) => {
    const guild = await Guild.findOne({ where: { id: req.params.guild_id as string } });
    if (!guild) throw DiscordApiErrors.UNKNOWN_GUILD;
    if (!webPagePublished(guild)) {
        const permission = await getPermission(req.user_id, guild.id).catch(() => null);
        if (!permission?.has("MANAGE_GUILD")) throw DiscordApiErrors.UNKNOWN_GUILD;
    }
    res.json(await serverWebPageResponse(guild, requestOrigin(req)));
});

export default router;

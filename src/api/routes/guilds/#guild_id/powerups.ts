import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { guildPowerupEntitlements } from "@spacebar/api/util";
import { Guild } from "@spacebar/database";
import { guildBoostTier } from "@spacebar/util";

const router = Router({ mergeParams: true });

router.get("/", route({}), async (req: Request, res: Response) => {
    const guild = await Guild.findOneOrFail({ where: { id: req.params.guild_id as string }, select: { id: true, premium_subscription_count: true } });
    res.json(guildPowerupEntitlements(guild.id, req.user_id, guildBoostTier(guild.premium_subscription_count ?? 0)));
});

export default router;

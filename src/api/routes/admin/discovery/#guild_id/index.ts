import { Request, Response, Router } from "express";
import { HTTPError } from "lambert-server/HTTPError";
import { route } from "@spacebar/api/middlewares";
import { Categories, Guild } from "@spacebar/database";
import { emitEvent, GuildUpdateEvent } from "@spacebar/util";
import { GuildCreateResponse } from "@spacebar/schemas";
import { indexDiscoveryGuild } from "@spacebar/api/util/handlers/Discovery";
import { describeDiscoveryApplications, discoveryReview, notifyDiscoveryApplication, setDiscoveryReview } from "@spacebar/api/util/handlers/DiscoveryReview";

const router = Router({ mergeParams: true });

const load = async (req: Request) => {
    const guild = await Guild.findOne({ where: { id: req.params.guild_id as string } });
    if (!guild || guild.federated_instance) throw new HTTPError("Unknown server", 404);
    return guild;
};

router.get("/", route({ right: "MANAGE_GUILDS", spacebarOnly: true, description: "A server's Discovery application" }), async (req: Request, res: Response) => {
    const guild = await load(req);
    if (!discoveryReview(guild)) throw new HTTPError("This server hasn't applied to Discovery", 404);
    const [application] = await describeDiscoveryApplications([guild], await Categories.find());
    res.json(application);
});

router.post(
    "/",
    route({
        right: "MANAGE_GUILDS",
        spacebarOnly: true,
        description: 'Approve or deny a server\'s Discovery application. Body: `{ action: "approve" | "deny", note?: string, notify?: boolean }`',
    }),
    async (req: Request, res: Response) => {
        const { action, note, notify } = (req.body ?? {}) as { action?: unknown; note?: unknown; notify?: unknown };
        if (action !== "approve" && action !== "deny") throw new HTTPError("action must be approve or deny", 400);
        if (note != null && (typeof note !== "string" || note.length > 1000)) throw new HTTPError("note must be text of at most 1000 characters", 400);
        const guild = await load(req);
        const review = discoveryReview(guild);
        if (!review) throw new HTTPError("This server hasn't applied to Discovery", 404);
        const now = new Date().toISOString();
        const cleanNote = typeof note === "string" && note.trim() ? note.trim() : null;
        if (action === "approve") {
            if (!guild.features.includes("DISCOVERABLE")) guild.features = [...guild.features, "DISCOVERABLE"];
            guild.discovery_excluded = false;
        } else {
            guild.features = guild.features.filter((feature) => feature !== "DISCOVERABLE");
            if (review.hold) guild.discovery_excluded = false;
        }
        setDiscoveryReview(guild, { ...review, status: action === "approve" ? "approved" : "denied", hold: false, reviewed_at: now, reviewed_by: req.user_id, note: cleanNote });
        await guild.save();
        await indexDiscoveryGuild(guild.id);
        const data = guild.toJSON();
        delete data.template_id;
        await emitEvent({
            event: "GUILD_UPDATE",
            data: {
                ...data,
                afk_channel_id: data.afk_channel_id ?? undefined,
                public_updates_channel_id: data.public_updates_channel_id ?? undefined,
                rules_channel_id: data.rules_channel_id ?? undefined,
                system_channel_id: data.system_channel_id ?? undefined,
            } satisfies GuildCreateResponse,
            guild_id: guild.id,
        } satisfies GuildUpdateEvent);
        if (notify !== false && guild.owner_id) notifyDiscoveryApplication(guild, guild.owner_id, action === "approve" ? "approved" : "denied", cleanNote);
        const [application] = await describeDiscoveryApplications([guild], await Categories.find());
        res.json(application);
    },
);

export default router;

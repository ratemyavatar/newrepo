import { In } from "typeorm";
import { Categories, Guild, User } from "@spacebar/database";
import { GuildDiscoveryReview } from "@spacebar/schemas";
import { Config } from "@spacebar/util";
import { discoveryMetadata } from "./Discovery";
import { sendSystemDM } from "../utility/systemAccounts";

export type DiscoveryApplicationChange = "submitted" | "withdrawn" | null;

export const discoveryReview = (guild: Pick<Guild, "discovery_metadata">): GuildDiscoveryReview | null => guild.discovery_metadata?.review ?? null;

export function setDiscoveryReview(guild: Guild, review: GuildDiscoveryReview) {
    guild.discovery_metadata = { ...(guild.discovery_metadata ?? discoveryMetadata(guild)), review };
}

export function trackDiscoveryApplication(guild: Guild, featuresBefore: string[], userId: string, staff: boolean): DiscoveryApplicationChange {
    const was = featuresBefore.includes("DISCOVERABLE");
    const listed = guild.features.includes("DISCOVERABLE");
    const review = discoveryReview(guild);
    const now = new Date().toISOString();
    if (!was && listed) {
        if (staff) {
            setDiscoveryReview(guild, { status: "approved", requested_at: now, requested_by: userId, reviewed_at: now, reviewed_by: userId, note: "Listed by staff" });
            if (review?.hold) guild.discovery_excluded = false;
            return null;
        }
        if (review?.status === "approved") return null;
        setDiscoveryReview(guild, { status: "pending", requested_at: now, requested_by: userId, hold: !guild.discovery_excluded || !!review?.hold });
        guild.discovery_excluded = true;
        return "submitted";
    }
    if (was && !listed && review?.status === "pending") {
        if (review.hold) guild.discovery_excluded = false;
        setDiscoveryReview(guild, { ...review, status: "withdrawn", hold: false, reviewed_at: now, reviewed_by: userId });
        return "withdrawn";
    }
    return null;
}

const instanceName = () => Config.get().general.instanceName;

export function notifyDiscoveryApplication(guild: Pick<Guild, "name">, ownerId: string, outcome: "submitted" | "approved" | "denied", note?: string | null) {
    const content = {
        submitted: `Thanks for applying to list **${guild.name}** on ${instanceName()} Discovery. Staff will review it, and it shows up in Discovery once it's approved. You'll get a message here either way.`,
        approved: `Good news: **${guild.name}** was approved and is now listed on ${instanceName()} Discovery.${note ? `\n\nNote from staff: ${note}` : ""}`,
        denied: `**${guild.name}** wasn't approved for ${instanceName()} Discovery, so it stays unlisted.${note ? `\n\nReason: ${note}` : ""} You can update your server and apply again from Server Settings > Access.`,
    }[outcome];
    sendSystemDM("official", ownerId, { content }).catch((error) => console.error("[Discovery] couldn't message the server owner", error));
}

export const DISCOVERY_REVIEW_STATUSES = ["pending", "approved", "denied", "withdrawn"] as const;

const pickUser = (user: User | undefined, id: string | null | undefined) =>
    id ? (user ? { id: user.id, username: user.username, discriminator: user.discriminator, global_name: user.global_name ?? null, avatar: user.avatar ?? null } : { id }) : null;

export async function describeDiscoveryApplications(guilds: Guild[], categories: Categories[]) {
    const ids = [
        ...new Set(
            guilds
                .flatMap((guild) => [guild.owner_id, guild.discovery_metadata?.review?.requested_by, guild.discovery_metadata?.review?.reviewed_by])
                .filter((id): id is string => !!id),
        ),
    ];
    const users = ids.length ? await User.find({ where: { id: In(ids) }, select: { id: true, username: true, discriminator: true, global_name: true, avatar: true } }) : [];
    const byId = new Map(users.map((user) => [user.id, user]));
    const online = guilds.length ? await Guild.countOnlineMembersIn(guilds.map((guild) => guild.id)) : new Map();
    const category = (id: number | null | undefined) => {
        const found = categories.find((entry) => entry.id === id);
        return found ? { id: found.id, name: found.name } : null;
    };
    return guilds.map((guild) => {
        const review = guild.discovery_metadata!.review!;
        const metadata = discoveryMetadata(guild);
        return {
            guild: {
                id: guild.id,
                name: guild.name,
                icon: guild.icon ?? null,
                banner: guild.banner ?? null,
                discovery_splash: guild.discovery_splash ?? null,
                description: guild.description ?? null,
                member_count: guild.member_count ?? 0,
                online_count: (online as Map<string, number>).get(guild.id) ?? 0,
                preferred_locale: guild.preferred_locale ?? null,
                features: guild.features,
                nsfw_level: guild.nsfw_level ?? 0,
                verification_level: guild.verification_level ?? 0,
                rules_channel_id: guild.rules_channel_id ?? null,
                listed: guild.features.includes("DISCOVERABLE") && !guild.discovery_excluded,
            },
            owner: pickUser(byId.get(guild.owner_id ?? ""), guild.owner_id),
            primary_category: category(metadata.primary_category_id),
            categories: (metadata.category_ids ?? []).map(category).filter(Boolean),
            keywords: metadata.keywords ?? [],
            about: metadata.about,
            reasons_to_join: metadata.reasons_to_join,
            social_links: metadata.social_links ?? [],
            status: review.status,
            requested_at: review.requested_at,
            requested_by: pickUser(byId.get(review.requested_by), review.requested_by),
            reviewed_at: review.reviewed_at ?? null,
            reviewed_by: pickUser(byId.get(review.reviewed_by ?? ""), review.reviewed_by),
            note: review.note ?? null,
        };
    });
}

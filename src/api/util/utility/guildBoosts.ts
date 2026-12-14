import { In, IsNull, Not } from "typeorm";
import { HTTPError } from "lambert-server/HTTPError";
import { Channel, Guild, Member, Message, PremiumGuildSlot, PremiumSubscription, Role, User } from "@spacebar/database";
import { effectivePremiumSince, emitEvent, guildBoostTier, GuildMemberUpdateEvent, GuildRoleCreateEvent, MessageCreateEvent, Snowflake } from "@spacebar/util";
import { arrangeRoles } from "./rolePositions";

export const NITRO_BOOSTS = 2;
export const BOOST_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
export const BOOST_PLAN_IDS = ["590665532894740483", "590665538238152709"];
export const MAX_EXTRA_BOOSTS = 100;
export const BOOSTER_ROLE_COLOR = 0xf47fff;
const SUPPRESS_PREMIUM_SUBSCRIPTIONS = 1 << 1;
const MESSAGE_BOOST = 8;

export const boostResponse = (slot: PremiumGuildSlot, user?: User) => ({
    id: slot.boost_id,
    user_id: slot.user_id,
    guild_id: slot.guild_id,
    ended: false,
    pause_ends_at: null,
    ...(user ? { user: user.toPublicUser() } : {}),
});

export const slotResponse = (slot: PremiumGuildSlot) => ({
    id: slot.id,
    subscription_id: slot.subscription_id,
    canceled: slot.canceled,
    cooldown_ends_at: slot.cooldown_ends_at && slot.cooldown_ends_at > new Date() ? slot.cooldown_ends_at.toISOString() : null,
    premium_guild_subscription: slot.guild_id ? boostResponse(slot) : null,
});

export async function syncBoostSlots(user_id: string, subs: PremiumSubscription[], nitroSubscriptionId: string | null) {
    const wanted = new Map<string, number>();
    if (nitroSubscriptionId) wanted.set(nitroSubscriptionId, NITRO_BOOSTS);
    for (const sub of subs) if (sub.boost_quantity > 0) wanted.set(sub.id, (wanted.get(sub.id) ?? 0) + Math.min(sub.boost_quantity, MAX_EXTRA_BOOSTS));
    const slots = await PremiumGuildSlot.find({ where: { user_id }, order: { created_at: "ASC" } });
    if (!slots.length && !wanted.size) return [];
    const kept: PremiumGuildSlot[] = [];
    const removed: PremiumGuildSlot[] = [];
    const used = new Map<string, number>();
    for (const slot of slots.sort((a, b) => Number(!!b.guild_id) - Number(!!a.guild_id))) {
        const count = used.get(slot.subscription_id) ?? 0;
        if (count < (wanted.get(slot.subscription_id) ?? 0)) {
            used.set(slot.subscription_id, count + 1);
            kept.push(slot);
        } else removed.push(slot);
    }
    const now = new Date();
    for (const [subscription_id, count] of wanted)
        for (let i = used.get(subscription_id) ?? 0; i < count; i++) {
            const slot = PremiumGuildSlot.create({
                id: Snowflake.generate(),
                user_id,
                subscription_id,
                guild_id: null,
                boost_id: null,
                boosted_at: null,
                cooldown_ends_at: null,
                canceled: false,
                created_at: now,
            });
            await slot.save();
            kept.push(slot);
        }
    if (removed.length) {
        const guilds = new Set(removed.map((slot) => slot.guild_id).filter((id): id is string => !!id));
        await PremiumGuildSlot.delete({ id: In(removed.map((slot) => slot.id)) });
        for (const guild_id of guilds) await recountGuildBoosts(guild_id);
    }
    return kept.sort((a, b) => a.created_at.getTime() - b.created_at.getTime());
}

export async function applyBoosts(user_id: string, guild_id: string, slot_ids: string[]) {
    if (!(await Member.exists({ where: { id: user_id, guild_id } }))) throw new HTTPError("You must be a member of this server to boost it", 403);
    const slots = await PremiumGuildSlot.find({ where: { user_id, id: In(slot_ids) } });
    if (!slots.length || slots.length !== new Set(slot_ids).size) throw new HTTPError("Unknown boost", 404);
    const now = new Date();
    for (const slot of slots) if (slot.guild_id !== guild_id && slot.cooldown_ends_at && slot.cooldown_ends_at > now) throw new HTTPError("This boost is on cooldown", 400);
    const previous = new Set<string>();
    let added = 0;
    for (const slot of slots) {
        if (slot.guild_id === guild_id) continue;
        if (slot.guild_id) {
            previous.add(slot.guild_id);
            slot.cooldown_ends_at = new Date(now.getTime() + BOOST_COOLDOWN_MS);
        }
        slot.guild_id = guild_id;
        slot.boost_id = Snowflake.generate();
        slot.boosted_at = now;
        await slot.save();
        added++;
    }
    for (const id of previous) await recountGuildBoosts(id);
    await recountGuildBoosts(guild_id, added ? { user_id, added } : undefined);
    return slots;
}

export async function removeBoost(user_id: string, guild_id: string, boost_id: string) {
    const slot = await PremiumGuildSlot.findOne({ where: { user_id, guild_id, boost_id } });
    if (!slot) throw new HTTPError("Unknown boost", 404);
    slot.guild_id = null;
    slot.boost_id = null;
    slot.boosted_at = null;
    slot.cooldown_ends_at = new Date(Date.now() + BOOST_COOLDOWN_MS);
    await slot.save();
    await recountGuildBoosts(guild_id);
}

async function boosterRole(guild_id: string, create: boolean) {
    const roles = await Role.find({ where: { guild_id, managed: true } });
    const existing = roles.find((role) => role.tags && "premium_subscriber" in role.tags);
    if (existing || !create) return existing ?? null;
    const role = Role.create({
        id: Snowflake.generate(),
        guild_id,
        name: "Server Booster",
        color: BOOSTER_ROLE_COLOR,
        colors: { primary_color: BOOSTER_ROLE_COLOR },
        hoist: false,
        managed: true,
        mentionable: false,
        permissions: "0",
        position: 1,
        flags: 0,
        tags: { premium_subscriber: null } as unknown as Role["tags"],
    });
    await role.save();
    const { roles: arranged } = await arrangeRoles(guild_id, [{ id: role.id, position: 1 }], { silent: [role.id] });
    role.position = arranged.find((x) => x.id === role.id)?.position ?? role.position;
    await emitEvent({ event: "GUILD_ROLE_CREATE", guild_id, data: { guild_id, role } } satisfies GuildRoleCreateEvent);
    return role;
}

async function syncBoosters(guild_id: string, slots: PremiumGuildSlot[]) {
    const since = new Map<string, number>();
    for (const slot of slots) {
        const at = slot.boosted_at?.getTime() ?? Date.now();
        since.set(slot.user_id, Math.min(since.get(slot.user_id) ?? at, at));
    }
    const role = await boosterRole(guild_id, since.size > 0);
    const current = await Member.find({ where: { guild_id, premium_since: Not(IsNull()) }, select: { id: true } });
    const affected = new Set([...since.keys(), ...current.map((member) => member.id)]);
    for (const user_id of affected) {
        const member = await Member.findOne({ where: { id: user_id, guild_id }, relations: { user: true, roles: true } });
        if (!member) continue;
        const wantedSince = since.get(user_id) ?? null;
        const hasRole = !!role && member.roles.some((x) => x.id === role.id);
        const wantRole = !!role && wantedSince !== null;
        if ((member.premium_since == null ? null : Number(member.premium_since)) === wantedSince && hasRole === wantRole) continue;
        member.premium_since = wantedSince ?? undefined;
        if (role && wantRole && !hasRole) member.roles.push(Role.create({ id: role.id }));
        if (role && !wantRole) member.roles = member.roles.filter((x) => x.id !== role.id);
        await member.save();
        await emitEvent({
            event: "GUILD_MEMBER_UPDATE",
            guild_id,
            data: { ...member.toPublicMember(), guild_id, user: member.user.toPublicUser(), roles: member.roles.map((x) => x.id).filter((id) => id !== guild_id) },
        } satisfies GuildMemberUpdateEvent);
    }
}

async function announceBoost(guild: Guild, user_id: string, count: number, tierBefore: number, tierAfter: number) {
    const channel_id = guild.system_channel_id;
    if (!channel_id || ((guild.system_channel_flags ?? 0) & SUPPRESS_PREMIUM_SUBSCRIPTIONS) !== 0) return;
    if (!(await Channel.exists({ where: { id: channel_id } }))) return;
    const author = await User.findOne({ where: { id: user_id } });
    if (!author) return;
    const message = Message.create({
        type: tierAfter > tierBefore ? MESSAGE_BOOST + tierAfter : MESSAGE_BOOST,
        guild_id: guild.id,
        channel_id,
        author,
        content: count > 1 ? String(count) : "",
        timestamp: new Date(),
        reactions: [],
        attachments: [],
        embeds: [],
        sticker_items: [],
        edited_timestamp: undefined,
        mentions: [],
        mention_channels: [],
        mention_roles: [],
        mention_everyone: false,
    });
    await message.insert();
    await Promise.all([
        emitEvent({ event: "MESSAGE_CREATE", channel_id, data: message.toJSON() } satisfies MessageCreateEvent),
        Channel.advanceLastMessage(channel_id, message.id),
    ]);
}

export async function recountGuildBoosts(guild_id: string, boost?: { user_id: string; added: number }) {
    const guild = await Guild.findOne({ where: { id: guild_id } });
    if (!guild) return;
    const slots = await PremiumGuildSlot.find({ where: { guild_id } });
    const tierBefore = guildBoostTier(guild.premium_subscription_count ?? 0);
    const tierAfter = guildBoostTier(slots.length);
    await Guild.update({ id: guild_id }, { premium_subscription_count: slots.length, premium_tier: tierAfter });
    await syncBoosters(guild_id, slots);
    await Guild.emitUpdate(guild_id);
    if (boost) await announceBoost(guild, boost.user_id, boost.added, tierBefore, tierAfter);
}

export async function guildBoosts(guild_id: string) {
    const slots = await PremiumGuildSlot.find({ where: { guild_id } });
    const users = slots.length ? await User.find({ where: { id: In([...new Set(slots.map((slot) => slot.user_id))]) } }) : [];
    const byId = new Map(users.map((user) => [user.id, user]));
    return slots.map((slot) => boostResponse(slot, byId.get(slot.user_id)));
}

export async function boosterSince(user_id: string) {
    const slots = await PremiumGuildSlot.find({ where: { user_id, guild_id: Not(IsNull()) }, select: { boosted_at: true } });
    const times = slots.map((slot) => slot.boosted_at?.getTime()).filter((time): time is number => time != null);
    return times.length ? effectivePremiumSince(new Date(Math.min(...times))) : null;
}

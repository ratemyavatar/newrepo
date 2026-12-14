import { Request } from "express";
import { In, IsNull, Not } from "typeorm";
import { Badge, QuestUserStatus, User } from "@spacebar/database";
import { badgeStats, Config, DiscordApiErrors, instanceName, loadStaffRoles, requestOrigin, staffBadgeRole } from "@spacebar/util";
import { arrangeBadges, BadgeSettings, badgeSettings, isStaffBadge } from "./badgeSettings";
import { boosterSince } from "./guildBoosts";
import { boosterBadges, effectivePremiumSince, premiumBadges, syncPremium } from "./premium";
import { isSubscriptionBadge } from "./profile";

export async function localProfileBadges(user: Pick<User, "id" | "badge_ids">) {
    const ids = user.badge_ids ?? [];
    const badges: { id: string; description: string; icon: string; link?: string }[] = ids.length ? await Badge.find({ where: { id: In(ids) } }) : [];
    const role = user.badge_ids?.includes(STAFF_BADGE_ID) ? null : staffBadgeRole(user.id, await loadStaffRoles());
    if (role) {
        const staffBadge = await ensureStaffBadge();
        badges.unshift({ id: `staff-role-${role.id}`, description: `${instanceName()} ${role.name}`, icon: staffBadge.icon, link: staffBadge.link });
    }
    return badges.filter((badge) => !isSubscriptionBadge(badge));
}
import { ensureStaffBadge, STAFF_BADGE_ID } from "./staffBadge";

export const DIRECTORY_STAFF_BADGE_ID = 22;

export const RARITY = { COMMON: 1, RARE: 2, EPIC: 3, MYTHIC: 5 } as const;
type Rarity = (typeof RARITY)[keyof typeof RARITY];

const KNOWN_BADGES: Record<string, number> = {
    staff: 22,
    partner: 2,
    certified_moderator: 3,
    hypesquad: 4,
    hypesquad_house_1: 5,
    hypesquad_house_2: 6,
    hypesquad_house_3: 7,
    bug_hunter_level_1: 8,
    bug_hunter_level_2: 9,
    verified_developer: 10,
    early_supporter: 11,
    legacy_username: 13,
    quest_completed: 14,
    orb_profile_badge: 16,
    account_age: 18,
    streaming: 19,
    game_time: 20,
    game_variety: 21,
};

const C = RARITY.COMMON;
const R = RARITY.RARE;
const E = RARITY.EPIC;
const M = RARITY.MYTHIC;

const KNOWN_RARITY: Record<number, Rarity> = { 2: E, 3: E, 4: E, 5: C, 6: C, 7: C, 8: E, 9: M, 10: R, 11: R, 13: C, 14: C, 16: R, 22: M };

export function directoryId(id: string): number | string {
    if (isStaffBadge({ id })) return DIRECTORY_STAFF_BADGE_ID;
    if (id === "premium" || /^premium_tenure_\d+_month_v2$/.test(id)) return 1;
    if (/^guild_booster_lvl\d$/.test(id)) return 12;
    return KNOWN_BADGES[id] ?? id;
}

const settingKey = (id: string) => (isStaffBadge({ id }) ? id : String(directoryId(id)));

type ProfileBadge = { id: string; description: string; icon: string; link?: string };
type Unit = "months" | "years" | "hours" | "games";
type Tier = { threshold: number; name: string; icon: string };
type Ladder = { badge_id: number; profile_id: string; name: string; description: string; unit: Unit; rarities: Rarity[]; tiers: Tier[] };
type LadderState = { value: number; owned: boolean; since: Date | null; label?: string; maxTier?: number };

const tiered = (names: string[], thresholds: number[], icon: (index: number) => string): Tier[] =>
    names.map((name, index) => ({ name, threshold: thresholds[index], icon: icon(index) }));
const TEN_STEP: Rarity[] = [C, C, C, R, R, R, E, E, E, M];
const TENURE_NAMES = ["Bronze", "Silver", "Gold", "Platinum", "Diamond", "Emerald", "Ruby", "Opal"];

const LADDERS = {
    premium: {
        badge_id: 1,
        profile_id: "premium",
        name: "Nitro",
        description: "Subscribe to Nitro. The badge levels up the longer you stay subscribed.",
        unit: "months",
        rarities: [C, C, R, R, E, E, M, M],
        tiers: tiered(TENURE_NAMES, [1, 3, 6, 12, 24, 36, 60, 72], (index) => `nitro_${TENURE_NAMES[index].toLowerCase()}`),
    },
    booster: {
        badge_id: 12,
        profile_id: "guild_booster",
        name: "Server Booster",
        description: "Boost a server. The badge levels up the longer you keep boosting.",
        unit: "months",
        rarities: [C, C, C, R, R, R, E, E, M],
        tiers: tiered(
            Array.from({ length: 9 }, (_, index) => `Level ${index + 1}`),
            [0, 2, 3, 6, 9, 12, 15, 18, 24],
            (index) => `guild_booster_lvl${index + 1}_v2`,
        ),
    },
    account_age: {
        badge_id: 18,
        profile_id: "account_age",
        name: "Account Age",
        description: "Earned for sticking around. It levels up every year.",
        unit: "years",
        rarities: TEN_STEP,
        tiers: tiered(
            ["Seed", "Sprout", "Bud", "Sapling", "Blossom", "Redwood", "Sequoia", "Bristlecone", "Stromatolite", "Primordial"],
            [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
            (index) => `account_age_${index + 1}`,
        ),
    },
    streaming: {
        badge_id: 19,
        profile_id: "streaming",
        name: "Streaming",
        description: "Earned for hours streamed to friends.",
        unit: "hours",
        rarities: TEN_STEP,
        tiers: tiered(
            ["Newcomer", "Fledgling", "Breakout", "Standout", "Trendsetter", "Headliner", "Star", "Sensation", "Visionary", "Phenomenon"],
            [1, 5, 20, 75, 150, 300, 500, 1000, 2000, 5000],
            (index) => `streaming_${index + 1}`,
        ),
    },
    game_time: {
        badge_id: 20,
        profile_id: "game_time",
        name: "Game Time",
        description: "Earned for hours played.",
        unit: "hours",
        rarities: TEN_STEP,
        tiers: tiered(
            ["Casual", "Recreational", "Dedicated", "Committed", "Serious", "Devoted", "Seasoned", "Ironclad", "Unshakeable", "Eternal"],
            [1, 5, 20, 75, 150, 300, 500, 1000, 2000, 5000],
            (index) => `game_time_${index + 1}`,
        ),
    },
    game_variety: {
        badge_id: 21,
        profile_id: "game_variety",
        name: "Game Variety",
        description: "Earned for the number of games played.",
        unit: "games",
        rarities: TEN_STEP,
        tiers: tiered(
            ["Sampler", "Dabbler", "Enthusiast", "Ranger", "Explorer", "Adventurer", "Voyager", "Maverick", "Polymath", "Universalist"],
            [2, 5, 10, 15, 20, 30, 40, 60, 80, 100],
            (index) => `game_variety_${index + 1}`,
        ),
    },
} satisfies Record<string, Ladder>;

type LadderName = keyof typeof LADDERS;
const EARNED: LadderName[] = ["account_age", "game_time", "game_variety", "streaming"];

const MONTH_MS = (365.25 / 12) * 24 * 60 * 60 * 1000;
const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;
const UNIT_WORD: Record<Unit, string> = { months: "month", years: "year", hours: "hour", games: "game" };

const milestone = (value: number, unit: Unit) => (value === 0 ? "Start boosting" : `${value.toLocaleString("en-US")} ${UNIT_WORD[unit]}${value === 1 ? "" : "s"}`);

const iconUrl = (icon: string) => `${(Config.get().cdn.endpointPublic || Config.get().api.endpointPublic || "").replace(/\/$/, "")}/badge-icons/${icon}.png`;

const tierKey = (ladder: Ladder, index: number) => `${ladder.profile_id}_${index + 1}`;

function currentTierIndex(ladder: Ladder, state: LadderState) {
    if (!state.owned) return -1;
    const limit = state.maxTier ?? ladder.tiers.length;
    let index = -1;
    ladder.tiers.forEach((tier, i) => {
        if (i < limit && state.value >= tier.threshold) index = i;
    });
    return index;
}

function ladderEntry(ladder: Ladder, state: LadderState, hidden: boolean) {
    const index = currentTierIndex(ladder, state);
    const limit = state.maxTier ?? ladder.tiers.length;
    const current = index >= 0 ? ladder.tiers[index] : null;
    const next = index + 1 < limit ? ladder.tiers[index + 1] : null;
    const span = ladder.unit === "years" ? YEAR_MS : ladder.unit === "months" ? MONTH_MS : 0;
    const tier_obtained_at: Record<string, string> =
        state.since && span
            ? Object.fromEntries(ladder.tiers.slice(0, index + 1).map((tier, i) => [tierKey(ladder, i), new Date(state.since!.getTime() + tier.threshold * span).toISOString()]))
            : {};
    const nitroWithoutTier = ladder.badge_id === LADDERS.premium.badge_id && state.owned;
    const icon = current?.icon ?? (nitroWithoutTier ? "nitro_subscriber" : ladder.tiers[0].icon);
    const value = Math.floor(state.value);
    return {
        badge_id: ladder.badge_id,
        name: ladder.name,
        description: ladder.description,
        owned: current !== null || nitroWithoutTier,
        hidden,
        is_earnable: true,
        rarity: ladder.rarities[Math.max(index, 0)],
        simple_icon_url: iconUrl(icon),
        simple_icon_raster_url: iconUrl(icon),
        complex_icon_static_url: null,
        complex_icon_animated_url: null,
        link: null,
        info_label: state.label ?? null,
        tiers: ladder.tiers.map((tier, i) => ({
            key: tierKey(ladder, i),
            name: tier.name,
            milestone_text: milestone(tier.threshold, ladder.unit),
            rarity: ladder.rarities[i],
            owned: i <= index,
            simple_icon_url: iconUrl(tier.icon),
            simple_icon_raster_url: iconUrl(tier.icon),
            complex_icon_static_url: null,
            complex_icon_animated_url: null,
            requirements: [{ threshold: tier.threshold, unit: ladder.unit }],
        })),
        current_tier: current ? tierKey(ladder, index) : null,
        next_tier: next ? tierKey(ladder, index + 1) : null,
        previous_acked_tier: current ? tierKey(ladder, index) : null,
        has_updates: false,
        requirements: next ? [{ threshold: next.threshold, unit: ladder.unit }] : [],
        progress: next ? [{ current: value, floor: current?.threshold ?? 0, threshold: next.threshold, unit: ladder.unit }] : [],
        stats: [{ unit: ladder.unit, value }],
        obtained_at: current || nitroWithoutTier ? (state.since?.toISOString() ?? null) : null,
        tier_obtained_at,
    };
}

function singleEntry(badge: ProfileBadge, hidden: boolean, owned = true) {
    const badge_id = directoryId(badge.id);
    return {
        badge_id,
        name: badge.description,
        description: badge.description,
        owned,
        hidden,
        is_earnable: !owned,
        rarity: typeof badge_id === "number" ? (KNOWN_RARITY[badge_id] ?? C) : C,
        simple_icon_url: iconUrl(badge.icon),
        simple_icon_raster_url: iconUrl(badge.icon),
        complex_icon_static_url: null,
        complex_icon_animated_url: null,
        link: badge.link ?? null,
        info_label: null,
        tiers: [],
        current_tier: null,
        next_tier: null,
        previous_acked_tier: null,
        has_updates: false,
        requirements: [],
        progress: [],
        stats: [],
        obtained_at: null,
        tier_obtained_at: {},
    };
}

const QUEST_BADGE: ProfileBadge = { id: "quest_completed", description: "Completed a Quest", icon: "quest_completed" };

type Owner = Pick<User, "id" | "badge_ids" | "account_preferences" | "created_at">;

const dateLabel = (prefix: string, at: Date | null) =>
    at ? `${prefix} ${at.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}` : undefined;

async function ladderStates(user: Owner) {
    await syncPremium(user.id);
    const premium = await User.findOne({ where: { id: user.id }, select: { id: true, premium_type: true, premium_since: true } });
    const nitroSince = premium?.premium_type ? (effectivePremiumSince(premium.premium_since) ?? null) : null;
    const boosting = await boosterSince(user.id);
    const stats = await badgeStats(user.id);
    const now = Date.now();
    const created = user.created_at ? new Date(user.created_at) : null;
    const states: Record<LadderName, LadderState> = {
        premium: {
            value: nitroSince ? (now - nitroSince.getTime()) / MONTH_MS : 0,
            owned: !!nitroSince,
            since: nitroSince,
            label: dateLabel("Subscriber since", nitroSince),
            maxTier: premium?.premium_type === 2 ? undefined : 0,
        },
        booster: { value: boosting ? (now - boosting.getTime()) / MONTH_MS : 0, owned: !!boosting, since: boosting, label: dateLabel("Server boosting since", boosting) },
        account_age: { value: created ? (now - created.getTime()) / YEAR_MS : 0, owned: !!created, since: created, label: dateLabel("Member since", created) },
        streaming: { value: stats.stream_seconds / 3600, owned: true, since: null },
        game_time: { value: stats.game_seconds / 3600, owned: true, since: null },
        game_variety: { value: stats.games, owned: true, since: null },
    };
    return { states, premium, boosting };
}

function earnedProfileBadge(ladder: Ladder, state: LadderState): ProfileBadge | null {
    const index = currentTierIndex(ladder, state);
    if (index < 0) return null;
    const tier = ladder.tiers[index];
    return { id: ladder.profile_id, description: `${ladder.name}: ${tier.name}, ${milestone(tier.threshold, ladder.unit)}`, icon: tier.icon };
}

export async function ownedProfileBadges(user: Owner, origin: string) {
    const { states, premium, boosting } = await ladderStates(user);
    const custom = (await localProfileBadges(user)) as ProfileBadge[];
    const subscription = premium ? (premiumBadges(premium, origin) as ProfileBadge[]) : [];
    const booster = boosterBadges(boosting, origin) as ProfileBadge[];
    const quest = (await QuestUserStatus.exists({ where: { user_id: user.id, completed_at: Not(IsNull()) } })) ? [QUEST_BADGE] : [];
    const earned = EARNED.map((name) => earnedProfileBadge(LADDERS[name], states[name])).filter((badge): badge is ProfileBadge => !!badge);
    return { badges: [...custom, ...subscription, ...booster, ...quest, ...earned], states };
}

const keyed = <T extends { id: string }>(badges: T[]) => badges.map((badge) => ({ id: settingKey(badge.id), badge }));

export function arrangeProfileBadges<T extends { id: string }>(badges: T[], settings: BadgeSettings) {
    const { visible, hidden } = arrangeBadges(keyed(badges), settings);
    return { visible: visible.map((item) => item.badge), hidden: hidden.map((item) => item.badge) };
}

export const settingTargets = (badges: { id: string }[]) => keyed(badges).map((item) => ({ id: item.id }));

export async function badgeDirectory(user: Owner, self: boolean, origin: string) {
    const { badges, states } = await ownedProfileBadges(user, origin);
    const { visible, hidden } = arrangeProfileBadges(badges, badgeSettings(user));
    const hiddenKeys = new Set(hidden.map((badge) => settingKey(badge.id)));
    const ladderIds = new Set<number | string>(Object.values(LADDERS).map((ladder) => ladder.badge_id));
    const singles = [...visible, ...(self ? hidden : [])]
        .filter((badge) => !ladderIds.has(directoryId(badge.id)))
        .map((badge) => singleEntry(badge, hiddenKeys.has(settingKey(badge.id))));
    const ladders = (Object.keys(LADDERS) as LadderName[])
        .map((name) => ladderEntry(LADDERS[name], states[name], hiddenKeys.has(String(LADDERS[name].badge_id))))
        .filter((entry) => self || (entry.owned && !entry.hidden));
    const unearned = self && !singles.some((entry) => entry.badge_id === KNOWN_BADGES.quest_completed) ? [singleEntry(QUEST_BADGE, false, false)] : [];
    const order = new Map(visible.map((badge, index) => [String(directoryId(badge.id)), index]));
    const rank = (entry: { badge_id: number | string; owned: boolean }) => (entry.owned ? (order.get(String(entry.badge_id)) ?? visible.length) : visible.length + 1);
    return [...singles, ...ladders, ...unearned].sort((a, b) => rank(a) - rank(b));
}

export async function loadBadgeOwner(userId: string, viewerId: string) {
    const id = userId === "@me" ? viewerId : userId;
    if (!/^\d{1,20}$/.test(id)) throw DiscordApiErrors.UNKNOWN_USER;
    const user = await User.findOne({
        where: { id },
        select: { id: true, badge_ids: true, account_preferences: true, created_at: true },
    });
    if (!user) throw DiscordApiErrors.UNKNOWN_USER;
    return { user, self: user.id === viewerId };
}

export const badgeOrigin = (req: Request) => requestOrigin(req);

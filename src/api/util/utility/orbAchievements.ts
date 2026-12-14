import { IsNull, Not } from "typeorm";
import { Member, PremiumGuildSlot, QuestUserStatus, Relationship, User } from "@spacebar/database";
import { emitEvent } from "@spacebar/util";
import { HTTPError } from "lambert-server/HTTPError";

export const ACHIEVEMENT_STATUS = { NONE: 0, IN_PROGRESS: 1, COMPLETED: 2, CLAIMED: 3 } as const;

type Achievement = { id: string; definition: number; title: string; reward: number; done: (user_id: string) => Promise<boolean> };

const ACHIEVEMENTS: Achievement[] = [
    {
        id: "first_quest",
        definition: 1,
        title: "Complete a Quest",
        reward: 100,
        done: (user_id) => QuestUserStatus.exists({ where: { user_id, claimed_at: Not(IsNull()) } }),
    },
    {
        id: "first_friend",
        definition: 2,
        title: "Add a friend",
        reward: 50,
        done: (user_id) => Relationship.exists({ where: { from_id: user_id, type: 1 } }),
    },
    {
        id: "join_servers",
        definition: 3,
        title: "Join 3 servers",
        reward: 50,
        done: async (user_id) => (await Member.count({ where: { id: user_id } })) >= 3,
    },
    {
        id: "boost_server",
        definition: 4,
        title: "Boost a server",
        reward: 100,
        done: (user_id) => PremiumGuildSlot.exists({ where: { user_id, guild_id: Not(IsNull()) } }),
    },
    {
        id: "avatar_decoration",
        definition: 5,
        title: "Wear an avatar decoration",
        reward: 50,
        done: (user_id) => User.exists({ where: { id: user_id, avatar_decoration_id: Not(IsNull()) } }),
    },
];

const claimedOf = async (user_id: string) =>
    (await User.findOne({ where: { id: user_id }, select: { id: true, account_preferences: true } }))?.account_preferences?.orb_achievements ?? {};

async function achievementResponse(user_id: string, achievement: Achievement, claimed: Record<string, unknown>) {
    const status = claimed[achievement.id] ? ACHIEVEMENT_STATUS.CLAIMED : (await achievement.done(user_id)) ? ACHIEVEMENT_STATUS.COMPLETED : ACHIEVEMENT_STATUS.IN_PROGRESS;
    return {
        achievement_identifier: achievement.id,
        achievement_definition_id: achievement.definition,
        title: achievement.title,
        reward_amount: achievement.reward,
        status,
    };
}

export async function listOrbAchievements(user_id: string) {
    const claimed = await claimedOf(user_id);
    const achievements = await Promise.all(ACHIEVEMENTS.map((achievement) => achievementResponse(user_id, achievement, claimed)));
    return {
        achievements,
        orb_multiplier: 1,
        nitro_gated_orb_multiplier: null,
        has_unclaimed_achievements: achievements.some((achievement) => achievement.status === ACHIEVEMENT_STATUS.COMPLETED),
    };
}

export async function achievementUnreadState(user_id: string) {
    const { has_unclaimed_achievements } = await listOrbAchievements(user_id);
    return { has_unread_new_achievement: false, has_unclaimed_achievements };
}

export async function achievementOrbs(user_id: string) {
    return Object.values(await claimedOf(user_id)).reduce((sum, claim) => sum + (claim.amount ?? 0), 0);
}

export async function claimOrbAchievement(user_id: string, id: string, balance: () => Promise<number>) {
    const achievement = ACHIEVEMENTS.find((item) => item.id === id);
    if (!achievement) throw new HTTPError("Unknown achievement", 404);
    const claimed = await claimedOf(user_id);
    if (!claimed[id]) {
        if (!(await achievement.done(user_id))) throw new HTTPError("Finish this first", 400);
        await User.setAccountPreferences(user_id, { orb_achievements: { ...claimed, [id]: { claimed_at: new Date().toISOString(), amount: achievement.reward } } });
        await emitEvent({ event: "VIRTUAL_CURRENCY_BALANCE_UPDATE", user_id, data: { balance: await balance() } });
    }
    return achievementResponse(user_id, achievement, await claimedOf(user_id));
}

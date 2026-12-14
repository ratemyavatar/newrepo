import { HTTPError } from "lambert-server/HTTPError";
import { IsNull, Not } from "typeorm";
import { Quest, QuestTaskProgress, QuestUserStatus } from "@spacebar/database";
import { emitEvent, Snowflake } from "@spacebar/util";
import { grantCollectible } from "./collectiblePurchases";
import { achievementOrbs } from "./orbAchievements";

export const QUEST_TASK_TYPES = ["WATCH_VIDEO", "PLAY_ACTIVITY"] as const;
export type QuestTaskType = (typeof QUEST_TASK_TYPES)[number];

export const QUEST_REWARD_COLLECTIBLE = 3;
export const QUEST_REWARD_ORBS = 4;
export const ORBS_SKU_ID = "1287881739531976815";

const QUEST_FEATURES = [3, 9, 14];
const MAX_HEARTBEAT_SECONDS = 120;
const VIDEO_SLACK_SECONDS = 15;

export interface QuestTask {
    type: QuestTaskType;
    target: number;
    applications?: { id: string }[];
    assets?: { video?: { url: string; width?: number; height?: number; thumbnail?: string; duration?: number } };
    messages?: { video_title?: string; task_title?: string; task_description?: string };
}

export interface QuestReward {
    type: number;
    sku_id: string;
    asset?: string | null;
    messages: { name: string; name_with_article: string; redemption_instructions_by_platform: Record<string, string> };
    orb_quantity?: number;
}

export interface QuestConfig {
    starts_at: string;
    expires_at: string;
    application: { id: string; name: string; link: string };
    assets: { hero: string; hero_video: string | null; quest_bar_hero: string; quest_bar_hero_video: string | null; game_tile: string; logotype: string };
    colors: { primary: string; secondary: string };
    messages: { quest_name: string; game_title: string; game_publisher: string };
    task_config_v2: { join_operator: "and" | "or"; tasks: Partial<Record<QuestTaskType, QuestTask>> };
    rewards_config: { assignment_method: number; rewards: QuestReward[]; rewards_expire_at: string | null; platforms: number[] };
    cta_config: { link: string; button_label: string };
}

const iso = (date: Date | null | undefined) => (date ? date.toISOString() : null);
const configOf = (quest: Quest) => quest.config as unknown as QuestConfig;

export const isQuestLive = (quest: Quest, now = new Date()) => {
    const config = configOf(quest);
    return quest.published && !quest.deleted && new Date(config.starts_at) <= now && new Date(config.expires_at) > now;
};

export const questConfigResponse = (quest: Quest) => {
    const config = configOf(quest);
    return {
        id: quest.id,
        config_version: 2,
        ...config,
        features: QUEST_FEATURES,
        share_policy: "shareable_everywhere",
    };
};

export const userStatusResponse = (status: QuestUserStatus) => ({
    user_id: status.user_id,
    quest_id: status.quest_id,
    enrolled_at: iso(status.enrolled_at),
    completed_at: iso(status.completed_at),
    claimed_at: iso(status.claimed_at),
    claimed_tier: null,
    orb_quantity_claimed: status.orb_quantity_claimed,
    last_stream_heartbeat_at: null,
    stream_progress_seconds: 0,
    dismissed_quest_content: status.dismissed_quest_content,
    progress: status.progress,
});

export const questResponse = (quest: Quest, status?: QuestUserStatus | null, preview = false) => ({
    id: quest.id,
    config: questConfigResponse(quest),
    user_status: status?.enrolled_at ? userStatusResponse(status) : null,
    targeted_content: [],
    preview,
});

export async function liveQuests(user_id: string) {
    const quests = (await Quest.find({ where: { published: true, deleted: false } })).filter((quest) => isQuestLive(quest));
    const statuses = quests.length ? await QuestUserStatus.find({ where: { user_id } }) : [];
    const byQuest = new Map(statuses.map((status) => [status.quest_id, status]));
    return quests
        .sort((a, b) => new Date(configOf(a).expires_at).getTime() - new Date(configOf(b).expires_at).getTime())
        .map((quest) => questResponse(quest, byQuest.get(quest.id)));
}

export async function claimedQuests(user_id: string) {
    const statuses = await QuestUserStatus.find({ where: { user_id, claimed_at: Not(IsNull()) }, relations: { quest: true } });
    return statuses.map((status) => {
        const config = questConfigResponse(status.quest);
        return {
            id: status.quest_id,
            config: {
                id: status.quest_id,
                starts_at: config.starts_at,
                expires_at: config.expires_at,
                features: config.features,
                colors: config.colors,
                assets: config.assets,
                messages: config.messages,
                rewards: config.rewards_config.rewards.map((reward) => ({
                    type: reward.type,
                    sku_id: reward.sku_id,
                    name: reward.messages.name,
                    name_with_article: reward.messages.name_with_article,
                    asset: reward.asset ?? null,
                    orb_quantity: reward.orb_quantity,
                })),
            },
            user_status: userStatusResponse(status),
        };
    });
}

export async function findQuest(quest_id: string, options: { preview?: boolean } = {}) {
    const quest = await Quest.findOne({ where: { id: quest_id } });
    if (!quest || quest.deleted || (!options.preview && !isQuestLive(quest))) throw new HTTPError("Unknown Quest", 404);
    return quest;
}

const emitStatus = (status: QuestUserStatus) => emitEvent({ event: "QUESTS_USER_STATUS_UPDATE", user_id: status.user_id, data: { user_status: userStatusResponse(status) } });

async function statusFor(user_id: string, quest_id: string) {
    return (
        (await QuestUserStatus.findOne({ where: { user_id, quest_id } })) ??
        QuestUserStatus.create({
            id: Snowflake.generate(),
            user_id,
            quest_id,
            enrolled_at: null,
            completed_at: null,
            claimed_at: null,
            orb_quantity_claimed: null,
            dismissed_quest_content: 0,
            progress: {},
        })
    );
}

async function enrolledStatus(user_id: string, quest_id: string) {
    const status = await QuestUserStatus.findOne({ where: { user_id, quest_id } });
    if (!status?.enrolled_at) throw new HTTPError("You haven't accepted this Quest", 400);
    return status;
}

export async function enrollQuest(user_id: string, quest_id: string) {
    await findQuest(quest_id);
    const status = await statusFor(user_id, quest_id);
    if (!status.enrolled_at) {
        status.enrolled_at = new Date();
        await status.save();
        await emitStatus(status);
    }
    return userStatusResponse(status);
}

function checkCompletion(quest: Quest, status: QuestUserStatus) {
    if (status.completed_at) return;
    const { join_operator, tasks } = configOf(quest).task_config_v2;
    const done = Object.keys(tasks).map((type) => !!status.progress[type]?.completed_at);
    if (done.length && (join_operator === "or" ? done.some(Boolean) : done.every(Boolean))) status.completed_at = new Date();
}

function advance(status: QuestUserStatus, task: QuestTask, value: number, now: Date, heartbeat = false) {
    const previous = status.progress[task.type];
    const capped = Math.min(task.target, Math.max(previous?.value ?? 0, Math.floor(value)));
    const completed = previous?.completed_at ?? (capped >= task.target ? now.toISOString() : null);
    status.progress = {
        ...status.progress,
        [task.type]: {
            event_name: task.type,
            value: capped,
            updated_at: now.toISOString(),
            completed_at: completed,
            ...(heartbeat ? { heartbeat: { last_beat_at: now.toISOString(), expires_at: null } } : {}),
        } satisfies QuestTaskProgress,
    };
}

export async function recordVideoProgress(user_id: string, quest_id: string, timestamp: number) {
    if (!Number.isFinite(timestamp) || timestamp < 0) throw new HTTPError("Invalid timestamp", 400);
    const quest = await findQuest(quest_id);
    const task = configOf(quest).task_config_v2.tasks.WATCH_VIDEO;
    if (!task) throw new HTTPError("This Quest has no video", 400);
    const status = await enrolledStatus(user_id, quest_id);
    const now = new Date();
    const previous = status.progress.WATCH_VIDEO;
    const since = previous ? (now.getTime() - new Date(previous.updated_at).getTime()) / 1000 : (now.getTime() - status.enrolled_at!.getTime()) / 1000;
    const reachable = (previous?.value ?? 0) + since + VIDEO_SLACK_SECONDS;
    advance(status, task, Math.min(timestamp, reachable), now);
    checkCompletion(quest, status);
    await status.save();
    await emitStatus(status);
    return userStatusResponse(status);
}

export async function recordHeartbeat(user_id: string, quest_id: string, body: { application_id?: string; terminal?: boolean }) {
    const quest = await findQuest(quest_id);
    const task = configOf(quest).task_config_v2.tasks.PLAY_ACTIVITY;
    if (!task) throw new HTTPError("This Quest has no activity to play", 400);
    if (task.applications?.length && !task.applications.some((application) => application.id === body.application_id))
        throw new HTTPError("This activity isn't part of the Quest", 400);
    const status = await enrolledStatus(user_id, quest_id);
    const now = new Date();
    const previous = status.progress.PLAY_ACTIVITY;
    const lastBeat = previous?.heartbeat?.last_beat_at ? new Date(previous.heartbeat.last_beat_at).getTime() : null;
    const gained = lastBeat === null ? 0 : Math.min(MAX_HEARTBEAT_SECONDS, Math.max(0, (now.getTime() - lastBeat) / 1000));
    advance(status, task, (previous?.value ?? 0) + gained, now, !body.terminal);
    checkCompletion(quest, status);
    await status.save();
    await emitStatus(status);
    return userStatusResponse(status);
}

export async function claimQuestReward(user_id: string, quest_id: string) {
    const quest = await findQuest(quest_id);
    const status = await enrolledStatus(user_id, quest_id);
    if (!status.completed_at) throw new HTTPError("Finish the Quest first", 400);
    const config = configOf(quest);
    const now = new Date();
    if (config.rewards_config.rewards_expire_at && new Date(config.rewards_config.rewards_expire_at) < now) throw new HTTPError("This reward has expired", 400);
    const entitlements: unknown[] = [];
    if (!status.claimed_at) {
        let orbs = 0;
        for (const reward of config.rewards_config.rewards) {
            if (reward.type === QUEST_REWARD_COLLECTIBLE) {
                await grantCollectible(user_id, reward.sku_id);
                entitlements.push({
                    id: Snowflake.generate(),
                    sku_id: reward.sku_id,
                    application_id: config.application.id,
                    user_id,
                    deleted: false,
                    starts_at: null,
                    ends_at: null,
                    type: 10,
                    tenant_metadata: {},
                    gift_code_flags: 0,
                    promotion_id: null,
                });
            } else if (reward.type === QUEST_REWARD_ORBS) orbs += reward.orb_quantity ?? 0;
        }
        status.claimed_at = now;
        if (orbs) status.orb_quantity_claimed = orbs;
        await status.save();
        await emitStatus(status);
        if (orbs) await emitEvent({ event: "VIRTUAL_CURRENCY_BALANCE_UPDATE", user_id, data: { balance: await orbBalance(user_id) } });
    }
    return { claimed_at: iso(status.claimed_at), entitlement_expiration_metadata: {}, entitlements, errors: [] };
}

export async function dismissQuestContent(user_id: string, quest_id: string, content: number) {
    const bit = { 0: 1 << 0, 1: 1 << 1, 10: 1 << 1, 13: 1 << 1, 4: 1 << 2, 5: 1 << 3 }[content];
    if (bit === undefined) throw new HTTPError("This can't be dismissed", 400);
    await findQuest(quest_id);
    const status = await statusFor(user_id, quest_id);
    status.dismissed_quest_content |= bit;
    await status.save();
    if (status.enrolled_at) await emitStatus(status);
    return userStatusResponse(status);
}

export async function orbBalance(user_id: string) {
    const statuses = await QuestUserStatus.find({ where: { user_id, orb_quantity_claimed: Not(IsNull()) }, select: { orb_quantity_claimed: true } });
    return statuses.reduce((sum, status) => sum + (status.orb_quantity_claimed ?? 0), 0) + (await achievementOrbs(user_id));
}

export async function questDecision(user_id: string) {
    const quests = await liveQuests(user_id);
    const quest = quests.find((entry) => !entry.user_status?.claimed_at && !((entry.user_status?.dismissed_quest_content ?? 0) & (1 << 1)));
    return quest ?? null;
}

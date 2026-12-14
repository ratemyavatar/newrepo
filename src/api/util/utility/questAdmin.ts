import { HTTPError } from "lambert-server/HTTPError";
import { IsNull, Not } from "typeorm";
import { Application, Quest, QuestUserStatus } from "@spacebar/database";
import { CollectibleItemType, Collectibles, Config, deleteFile, handleFile, Snowflake } from "@spacebar/util";
import { ORBS_SKU_ID, QUEST_REWARD_COLLECTIBLE, QUEST_REWARD_ORBS, QuestConfig, QuestReward, QuestTask, QuestTaskType } from "./quests";

export interface AdminQuestBody {
    quest_name?: string;
    game_title?: string;
    game_publisher?: string;
    starts_at?: string;
    expires_at?: string;
    primary_color?: string;
    secondary_color?: string;
    task_type?: QuestTaskType;
    target_seconds?: number;
    video?: string;
    video_title?: string;
    application_id?: string;
    reward_type?: "collectible" | "orbs";
    reward_sku_id?: string;
    orb_quantity?: number;
    cta_link?: string;
    cta_label?: string;
    hero?: string;
    quest_bar_hero?: string;
    game_tile?: string;
    logotype?: string;
    published?: boolean;
}

const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const VIDEO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm" };
const ASSET_FIELDS = ["hero", "quest_bar_hero", "game_tile", "logotype"] as const;
const COLOR = /^#[0-9a-f]{6}$/i;
const MAX_TARGET_SECONDS = 24 * 60 * 60;
const MAX_ORBS = 100000;

const text = (value: unknown, field: string, max: number, required = true) => {
    const result = typeof value === "string" ? value.trim() : "";
    if (required && !result) throw new HTTPError(`${field} is required`, 400);
    if (result.length > max) throw new HTTPError(`${field} is longer than ${max} characters`, 400);
    return result;
};

const date = (value: unknown, field: string) => {
    const result = typeof value === "string" ? new Date(value) : null;
    if (!result || Number.isNaN(result.getTime())) throw new HTTPError(`${field} must be a date`, 400);
    return result;
};

async function storeAsset(quest_id: string, value: string | undefined, previous: string | null | undefined, types: Record<string, string>, field: string) {
    if (value === undefined) return previous ?? null;
    if (!value) return null;
    if (!value.startsWith("data:")) {
        if (value === previous) return previous;
        throw new HTTPError(`${field} must be an uploaded file`, 400);
    }
    const mime = value.slice(5, value.indexOf(";"));
    const extension = types[mime];
    if (!extension) throw new HTTPError(`${field} must be ${Object.values(types).join(", ")}`, 400);
    const hash = await handleFile(`/app-assets/${quest_id}`, value);
    return `app-assets/${quest_id}/${hash}.${extension}`;
}

export function mp4Duration(file: Buffer): number | null {
    const find = (start: number, end: number, type: string) => {
        for (let at = start; at + 8 <= end; ) {
            let size = file.readUInt32BE(at);
            let header = 8;
            if (size === 1 && at + 16 <= end) {
                size = Number(file.readBigUInt64BE(at + 8));
                header = 16;
            } else if (size === 0) size = end - at;
            if (size < header || at + size > end) return null;
            if (file.toString("latin1", at + 4, at + 8) === type) return { start: at + header, end: at + size };
            at += size;
        }
        return null;
    };
    const moov = find(0, file.length, "moov");
    const mvhd = moov && find(moov.start, moov.end, "mvhd");
    if (!mvhd || mvhd.end - mvhd.start < 32) return null;
    const v1 = file[mvhd.start] === 1;
    const timescale = file.readUInt32BE(mvhd.start + (v1 ? 20 : 12));
    const duration = v1 ? Number(file.readBigUInt64BE(mvhd.start + 24)) : file.readUInt32BE(mvhd.start + 16);
    return timescale ? duration / timescale : null;
}

const videoDuration = (value: string | undefined) => (value?.startsWith("data:video/mp4;base64,") ? mp4Duration(Buffer.from(value.slice(value.indexOf(",") + 1), "base64")) : null);

async function reward(body: AdminQuestBody, previous?: QuestReward): Promise<QuestReward> {
    if (body.reward_type === "orbs") {
        const quantity = Math.floor(Number(body.orb_quantity));
        if (!Number.isFinite(quantity) || quantity < 1 || quantity > MAX_ORBS) throw new HTTPError(`Orbs must be between 1 and ${MAX_ORBS}`, 400);
        return {
            type: QUEST_REWARD_ORBS,
            sku_id: ORBS_SKU_ID,
            asset: null,
            orb_quantity: quantity,
            messages: { name: `${quantity} Orbs`, name_with_article: `${quantity} Orbs`, redemption_instructions_by_platform: {} },
        };
    }
    const sku_id = text(body.reward_sku_id ?? previous?.sku_id, "The reward", 20);
    const product = await Collectibles.product(sku_id);
    if (!product) throw new HTTPError("The reward must be an item from the Shop", 400);
    const item = product.items?.[0];
    const asset = item?.type === CollectibleItemType.AVATAR_DECORATION && item.asset ? `avatar-decoration-presets/${item.asset}.png` : null;
    return {
        type: QUEST_REWARD_COLLECTIBLE,
        sku_id,
        asset,
        messages: { name: product.name, name_with_article: `the ${product.name}`, redemption_instructions_by_platform: {} },
    };
}

export async function buildQuestConfig(quest_id: string, body: AdminQuestBody, previous?: QuestConfig): Promise<QuestConfig> {
    const starts_at = date(body.starts_at ?? previous?.starts_at, "The start");
    const expires_at = date(body.expires_at ?? previous?.expires_at, "The end");
    if (expires_at <= starts_at) throw new HTTPError("The Quest must end after it starts", 400);
    const quest_name = text(body.quest_name ?? previous?.messages.quest_name, "The Quest name", 100);
    const game_title = text(body.game_title ?? previous?.messages.game_title, "The game title", 100);
    const game_publisher = text(body.game_publisher ?? previous?.messages.game_publisher, "The publisher", 100);
    const primary = body.primary_color ?? previous?.colors.primary ?? "#5865F2";
    const secondary = body.secondary_color ?? previous?.colors.secondary ?? "#3C45A5";
    if (!COLOR.test(primary) || !COLOR.test(secondary)) throw new HTTPError("Colours must look like #5865F2", 400);

    const task_type = body.task_type ?? (previous && (Object.keys(previous.task_config_v2.tasks)[0] as QuestTaskType)) ?? "WATCH_VIDEO";
    if (task_type !== "WATCH_VIDEO" && task_type !== "PLAY_ACTIVITY") throw new HTTPError("Unknown task", 400);
    const previousTask = previous?.task_config_v2.tasks[task_type];
    const target = Math.floor(Number(body.target_seconds ?? previousTask?.target));
    if (!Number.isFinite(target) || target < 1 || target > MAX_TARGET_SECONDS) throw new HTTPError("The task length must be between 1 second and a day", 400);

    const cta_link = text(body.cta_link ?? previous?.cta_config.link ?? "", "The button link", 500, false);
    if (cta_link && !/^https?:\/\//i.test(cta_link)) throw new HTTPError("The button link must start with http:// or https://", 400);
    const cta_label = text(body.cta_label ?? previous?.cta_config.button_label ?? "", "The button label", 40, false) || "Learn More";

    let application = { id: quest_id, name: game_title, link: cta_link };
    const task: QuestTask = { type: task_type, target };
    if (task_type === "PLAY_ACTIVITY") {
        const application_id = text(body.application_id ?? previousTask?.applications?.[0]?.id, "The activity", 20);
        const app = await Application.findOne({ where: { id: application_id }, select: { id: true, name: true } });
        if (!app) throw new HTTPError("Unknown activity", 400);
        application = { id: app.id, name: app.name, link: cta_link };
        task.applications = [{ id: app.id }];
    } else {
        const video = await storeAsset(quest_id, body.video, previousTask?.assets?.video?.url, VIDEO_TYPES, "The video");
        if (!video) throw new HTTPError("A video Quest needs a video", 400);
        const duration = video === previousTask?.assets?.video?.url ? previousTask.assets.video.duration : (videoDuration(body.video) ?? undefined);
        if (duration && duration >= 1) task.target = Math.min(task.target, Math.floor(duration));
        task.assets = { video: { url: video, width: 1920, height: 1080, ...(duration ? { duration } : {}) } };
        task.messages = { video_title: text(body.video_title ?? previousTask?.messages?.video_title ?? quest_name, "The video title", 100) };
    }

    const assets: Record<string, string | null> = {};
    for (const field of ASSET_FIELDS) assets[field] = await storeAsset(quest_id, body[field], previous?.assets[field], IMAGE_TYPES, field.replaceAll("_", " "));
    if (!assets.hero || !assets.game_tile || !assets.logotype) throw new HTTPError("A Quest needs a hero image, a game tile and a logotype", 400);

    return {
        starts_at: starts_at.toISOString(),
        expires_at: expires_at.toISOString(),
        application,
        assets: {
            hero: assets.hero,
            hero_video: null,
            quest_bar_hero: assets.quest_bar_hero ?? assets.hero,
            quest_bar_hero_video: null,
            game_tile: assets.game_tile,
            logotype: assets.logotype,
        },
        colors: { primary, secondary },
        messages: { quest_name, game_title, game_publisher },
        task_config_v2: { join_operator: "and", tasks: { [task_type]: task } },
        rewards_config: { assignment_method: 1, rewards: [await reward(body, previous?.rewards_config.rewards[0])], rewards_expire_at: null, platforms: [0] },
        cta_config: { link: cta_link || "/quest-home", button_label: cta_label },
    };
}

const assetUrls = (config: QuestConfig) => {
    const cdn = (Config.get().cdn.endpointPublic ?? "").replace(/\/+$/, "");
    const url = (asset: string | null | undefined) => (asset ? `${cdn}/${asset}` : null);
    return {
        hero: url(config.assets.hero),
        quest_bar_hero: url(config.assets.quest_bar_hero),
        game_tile: url(config.assets.game_tile),
        logotype: url(config.assets.logotype),
        video: url(config.task_config_v2.tasks.WATCH_VIDEO?.assets?.video?.url),
    };
};

export async function adminQuestResponse(quest: Quest) {
    const statuses = await QuestUserStatus.find({ where: { quest_id: quest.id }, select: { enrolled_at: true, completed_at: true, claimed_at: true } });
    return {
        id: quest.id,
        published: quest.published,
        created_at: quest.created_at.toISOString(),
        updated_at: quest.updated_at.toISOString(),
        config: quest.config,
        asset_urls: assetUrls(quest.config as unknown as QuestConfig),
        stats: {
            enrolled: statuses.filter((status) => status.enrolled_at).length,
            completed: statuses.filter((status) => status.completed_at).length,
            claimed: statuses.filter((status) => status.claimed_at).length,
        },
    };
}

export async function createQuest(body: AdminQuestBody) {
    const id = Snowflake.generate();
    const now = new Date();
    const quest = Quest.create({
        id,
        config: (await buildQuestConfig(id, body)) as unknown as Record<string, unknown>,
        published: body.published === true,
        created_at: now,
        updated_at: now,
    });
    await quest.save();
    return quest;
}

export async function updateQuest(quest: Quest, body: AdminQuestBody) {
    quest.config = (await buildQuestConfig(quest.id, body, quest.config as unknown as QuestConfig)) as unknown as Record<string, unknown>;
    if (typeof body.published === "boolean") quest.published = body.published;
    quest.updated_at = new Date();
    await quest.save();
    return quest;
}

export async function deleteQuest(quest: Quest) {
    if (await QuestUserStatus.exists({ where: { quest_id: quest.id, claimed_at: Not(IsNull()) } })) {
        quest.deleted = true;
        quest.published = false;
        quest.updated_at = new Date();
        await quest.save();
        await QuestUserStatus.delete({ quest_id: quest.id, claimed_at: IsNull() });
        return;
    }
    const config = quest.config as unknown as QuestConfig;
    const files = [...Object.values(config.assets), ...Object.values(config.task_config_v2.tasks).map((task) => task?.assets?.video?.url)].filter(
        (asset): asset is string => !!asset?.startsWith(`app-assets/${quest.id}/`),
    );
    await quest.remove();
    await Promise.all(files.map((file) => deleteFile(`/${file.replace(/\.[a-z0-9]+$/, "")}`).catch(() => null)));
}

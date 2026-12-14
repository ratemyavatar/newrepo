import { In, Not } from "typeorm";
import { Application, Guild, Message, Recipient, User, UserBadgeStats } from "@spacebar/database";
import { badgeStats } from "@spacebar/util";
import { HTTPError } from "lambert-server/HTTPError";

const MAX_CHARACTER_BYTES = 8192;
const SAMPLE = 5000;
const CUSTOM_EMOJI = /<(a?):(\w{2,32}):(\d{1,20})>/g;
const UNICODE_EMOJI = /\p{Extended_Pictographic}/gu;

const yearRange = (now = new Date()) => ({ start: new Date(Date.UTC(now.getUTCFullYear(), 0, 1)), end: new Date(Date.UTC(now.getUTCFullYear() + 1, 0, 1)) });

const percentile = (mine: number, everyone: number[]) => (everyone.length ? Math.round((100 * everyone.filter((value) => value < mine).length) / everyone.length) : 0);

const guildJson = (guild: Guild) => ({
    id: guild.id,
    name: guild.name,
    icon: guild.icon ?? null,
    description: guild.description ?? null,
    splash: guild.splash ?? null,
    discovery_splash: guild.discovery_splash ?? null,
    features: guild.features ?? [],
});

function yearMessages(author_id?: string) {
    const { start, end } = yearRange();
    const query = Message.createQueryBuilder("m").where("m.timestamp >= :start AND m.timestamp < :end", { start, end });
    return author_id ? query.andWhere("m.author_id = :author_id", { author_id }) : query;
}

async function messageCounts() {
    const rows = await yearMessages().select("m.author_id", "author_id").addSelect("COUNT(*)", "count").andWhere("m.author_id IS NOT NULL").groupBy("m.author_id").getRawMany();
    return rows.map((row) => Number(row.count));
}

async function guildStats(user_id: string) {
    const rows = await yearMessages(user_id)
        .select("m.guild_id", "guild_id")
        .addSelect("COUNT(*)", "count")
        .addSelect("COUNT(DISTINCT DATE(m.timestamp))", "days")
        .andWhere("m.guild_id IS NOT NULL")
        .groupBy("m.guild_id")
        .orderBy("count", "DESC")
        .limit(5)
        .getRawMany();
    const guilds = rows.length ? await Guild.find({ where: { id: In(rows.map((row) => String(row.guild_id))) } }) : [];
    return rows.flatMap((row) => {
        const guild = guilds.find((item) => item.id === String(row.guild_id));
        if (!guild) return [];
        const days = Number(row.days);
        return [
            {
                guild: guildJson(guild),
                num_messages_sent: Number(row.count),
                num_voice_minutes: 0,
                num_days_interacted: days,
                num_days_interacted_percentile: Math.min(99, Math.round((days / 365) * 100)),
            },
        ];
    });
}

async function dmPartners(user_id: string) {
    const rows = await yearMessages(user_id)
        .select("m.channel_id", "channel_id")
        .addSelect("COUNT(*)", "count")
        .andWhere("m.guild_id IS NULL")
        .groupBy("m.channel_id")
        .orderBy("count", "DESC")
        .limit(20)
        .getRawMany();
    if (!rows.length) return [];
    const recipients = await Recipient.find({
        where: { channel_id: In(rows.map((row) => String(row.channel_id))), user_id: Not(user_id) },
        select: { channel_id: true, user_id: true },
    });
    const partners = rows.flatMap((row) => {
        const others = recipients.filter((recipient) => recipient.channel_id === String(row.channel_id));
        return others.length === 1 ? [{ user_id: others[0].user_id, count: Number(row.count) }] : [];
    });
    const users = partners.length ? await User.find({ where: { id: In(partners.map((partner) => partner.user_id)) } }) : [];
    return partners.flatMap((partner) => {
        const user = users.find((item) => item.id === partner.user_id);
        return user ? [{ user: user.toPublicUser(), count: partner.count }] : [];
    });
}

async function emojiStats(user_id?: string) {
    const rows = await yearMessages(user_id).select("m.content", "content").andWhere("m.content IS NOT NULL").orderBy("m.timestamp", "DESC").limit(SAMPLE).getRawMany();
    const custom = new Map<string, { id: string; name: string; animated: boolean; count: number }>();
    let total = 0;
    for (const { content } of rows as { content: string }[]) {
        for (const [, animated, name, id] of content.matchAll(CUSTOM_EMOJI)) {
            total++;
            const entry = custom.get(id) ?? { id, name, animated: !!animated, count: 0 };
            entry.count++;
            custom.set(id, entry);
        }
        total += content.replace(CUSTOM_EMOJI, "").match(UNICODE_EMOJI)?.length ?? 0;
    }
    const emojis = [...custom.values()].sort((a, b) => b.count - a.count).slice(0, 5);
    return {
        total,
        emojis: emojis.map(({ id, name, animated }) => ({ id, name, animated })),
        words: rows.reduce((sum, { content }) => sum + (content.trim() ? content.trim().split(/\s+/).length : 0), 0),
        sampled: rows.length,
    };
}

async function gameEntries(names: string[]) {
    if (!names.length) return [];
    const apps = await Application.createQueryBuilder("a").where("LOWER(a.name) IN (:...names)", { names }).getMany();
    return apps.map((app) => ({ game: { id: app.id, name: app.name, icon_hash: app.icon ?? null }, num_sessions: 1 }));
}

async function userStats(user_id: string) {
    const [counts, guilds, partners, emojis, games, everyoneGames] = await Promise.all([
        messageCounts(),
        guildStats(user_id),
        dmPartners(user_id),
        emojiStats(user_id),
        badgeStats(user_id),
        UserBadgeStats.find({ select: { user_id: true, games: true, game_seconds: true } }),
    ]);
    const messages = await yearMessages(user_id).getCount();
    const playedNames = (await UserBadgeStats.findOne({ where: { user_id }, select: { user_id: true, games: true } }))?.games ?? [];
    const daysPlayed = Math.ceil(games.game_seconds / 86400);
    const power = Math.round(messages + emojis.total * 2 + guilds.reduce((sum, guild) => sum + guild.num_days_interacted, 0) * 5 + games.game_seconds / 3600);
    return {
        voice: { total_voice_minutes: 0, total_voice_minutes_percentile: 0 },
        messages: { num_messages_sent: messages, num_messages_sent_percentile: percentile(messages, counts) },
        guilds: { guilds },
        emojis: { num_emojis_sent: emojis.total, num_emojis_sent_percentile: 0, emojis: emojis.emojis },
        games: {
            total_games_played: games.games,
            total_games_played_percentile: percentile(
                games.games,
                everyoneGames.map((row) => row.games.length),
            ),
            games: await gameEntries(playedNames.slice(0, 50)),
            total_days_played: daysPlayed,
            total_days_played_percentile: percentile(
                games.game_seconds,
                everyoneGames.map((row) => row.game_seconds),
            ),
        },
        sidekick: partners[0] ? { user: partners[0].user, num_messages_sent: partners[0].count, num_voice_minutes: 0 } : null,
        users: partners.slice(0, 3).map((partner) => ({ user: partner.user })),
        power: { power_level: power, power_level_percentile: percentile(messages, counts) },
    };
}

async function globalStats() {
    const [sample, totalMessages, guilds] = await Promise.all([
        yearMessages().select("m.timestamp", "timestamp").orderBy("m.timestamp", "DESC").limit(SAMPLE).getRawMany(),
        yearMessages().getCount(),
        Guild.find({ order: { member_count: "DESC" }, take: 5 }),
    ]);
    const hours = new Array(24).fill(0);
    for (const { timestamp } of sample) hours[new Date(timestamp).getUTCHours()]++;
    const emojis = await emojiStats();
    const scale = emojis.sampled ? totalMessages / emojis.sampled : 0;
    return {
        voice: { peak_hour_utc: hours.indexOf(Math.max(...hours)) },
        messages: { num_words_sent: Math.round(emojis.words * scale) },
        guilds: { guilds_by_members: guilds.map((guild) => ({ guild: guildJson(guild) })) },
        emojis: { num_emojis_sent: Math.round(emojis.total * scale), num_reactions_added: 0, emojis: emojis.emojis.map((emoji) => ({ emoji })) },
        games: { games_by_players: [], new_games_by_players: [], indie_games_by_players: [], games_by_stream_watch_minutes: [], num_users_played_every_day: 0 },
    };
}

const storedCharacter = async (user_id: string) =>
    (await User.findOne({ where: { id: user_id }, select: { id: true, account_preferences: true } }))?.account_preferences?.checkpoint_character ?? null;

export async function checkpoint(user_id: string) {
    const [stats, global_stats, character] = await Promise.all([userStats(user_id), globalStats(), storedCharacter(user_id)]);
    return { stats, global_stats, character, compact_assets: false };
}

export async function completeCheckpoint(user_id: string, character: unknown) {
    if (!character || typeof character !== "object" || Array.isArray(character)) throw new HTTPError("Send the finished character", 400);
    if (JSON.stringify(character).length > MAX_CHARACTER_BYTES) throw new HTTPError("That character is too big", 400);
    const entries = Object.entries(character);
    if (entries.some(([, value]) => value !== null && !["string", "number", "boolean"].includes(typeof value))) throw new HTTPError("A character is a list of traits", 400);
    await User.setAccountPreferences(user_id, { checkpoint_character: Object.fromEntries(entries) as Record<string, string | number | boolean | null> });
}

export async function resetCheckpoint(user_id: string) {
    await User.setAccountPreferences(user_id, { checkpoint_character: null });
}

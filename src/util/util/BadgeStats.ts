import { User, UserBadgeStats } from "@spacebar/database";

const MAX_SPAN_SECONDS = 12 * 60 * 60;
const MAX_GAMES = 500;

const span = (since: Date | null, now: Date) => (since ? Math.min(MAX_SPAN_SECONDS, Math.max(0, Math.floor((now.getTime() - since.getTime()) / 1000))) : 0);

async function statsFor(user_id: string) {
    return (
        (await UserBadgeStats.findOne({ where: { user_id } })) ??
        UserBadgeStats.create({ user_id, game_seconds: 0, games: [], playing: null, playing_since: null, stream_seconds: 0, streaming_since: null, stream_watched: false })
    );
}

const playedGame = (activities: { type?: number; name?: string }[] | undefined) =>
    activities
        ?.find((activity) => activity?.type === 0 && typeof activity.name === "string" && activity.name.trim())
        ?.name?.trim()
        .slice(0, 128) ?? null;

const personalized = async (user_id: string) => {
    const user = await User.findOne({ where: { id: user_id }, select: { id: true, account_preferences: true } });
    return user?.account_preferences?.consents?.personalization !== false;
};

export async function trackPlaying(user_id: string, activities: { type?: number; name?: string }[] | undefined) {
    const game = (await personalized(user_id)) ? playedGame(activities) : null;
    const stats = await statsFor(user_id);
    if (stats.playing === game && (game === null || stats.playing_since)) return;
    const now = new Date();
    stats.game_seconds += span(stats.playing_since, now);
    stats.playing = game;
    stats.playing_since = game ? now : null;
    const key = game?.toLowerCase();
    if (key && !stats.games.includes(key) && stats.games.length < MAX_GAMES) stats.games = [...stats.games, key];
    await stats.save();
}

export async function trackStreamStart(user_id: string) {
    if (!(await personalized(user_id))) return;
    const stats = await statsFor(user_id);
    const now = new Date();
    if (stats.streaming_since && stats.stream_watched) stats.stream_seconds += span(stats.streaming_since, now);
    stats.streaming_since = now;
    stats.stream_watched = false;
    await stats.save();
}

export async function trackStreamWatched(owner_id: string) {
    await UserBadgeStats.update({ user_id: owner_id, stream_watched: false }, { stream_watched: true });
}

export async function trackStreamEnd(user_id: string) {
    const stats = await UserBadgeStats.findOne({ where: { user_id } });
    if (!stats?.streaming_since) return;
    if (stats.stream_watched) stats.stream_seconds += span(stats.streaming_since, new Date());
    stats.streaming_since = null;
    stats.stream_watched = false;
    await stats.save();
}

export async function badgeStats(user_id: string) {
    const stats = await UserBadgeStats.findOne({ where: { user_id } });
    const now = new Date();
    return {
        game_seconds: (stats?.game_seconds ?? 0) + span(stats?.playing_since ?? null, now),
        games: stats?.games.length ?? 0,
        stream_seconds: (stats?.stream_seconds ?? 0) + (stats?.stream_watched ? span(stats.streaming_since, now) : 0),
    };
}

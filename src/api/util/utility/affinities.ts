import { Message, Recipient, Relationship } from "@spacebar/database";
import { ChannelType, RelationshipType } from "@spacebar/schemas";

const WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const LIMIT = 100;

type Score = { other_user_id: string; messages: number; is_friend: boolean };

async function dmCounts(user_id: string, since: Date) {
    const rows: { other: string; total: string | number }[] = await Recipient.createQueryBuilder("mine")
        .select("other.user_id", "other")
        .addSelect("COUNT(m.id)", "total")
        .innerJoin("channels", "c", "c.id = mine.channel_id AND c.type = :dm", { dm: ChannelType.DM })
        .innerJoin("recipients", "other", "other.channel_id = mine.channel_id AND other.user_id != mine.user_id")
        .leftJoin("messages", "m", "m.channel_id = mine.channel_id AND m.timestamp > :since", { since })
        .where("mine.user_id = :user_id", { user_id })
        .groupBy("other.user_id")
        .getRawMany();
    return new Map(rows.map((row) => [String(row.other), Number(row.total) || 0]));
}

export async function userAffinityScores(user_id: string, now = Date.now()): Promise<Score[]> {
    const [counts, friends] = await Promise.all([
        dmCounts(user_id, new Date(now - WINDOW_MS)),
        Relationship.find({ where: { from_id: user_id, type: RelationshipType.FRIEND }, select: { to_id: true } }),
    ]);
    const friendIds = new Set(friends.map((friend) => friend.to_id));
    const ids = new Set([...counts.keys(), ...friendIds]);
    return [...ids]
        .map((id) => ({ other_user_id: id, messages: counts.get(id) ?? 0, is_friend: friendIds.has(id) }))
        .sort((a, b) => b.messages - a.messages || Number(b.is_friend) - Number(a.is_friend))
        .slice(0, LIMIT);
}

const probability = (messages: number, top: number) => (top > 0 ? Math.min(messages / top, 1) : 0);

export async function userAffinitiesV2(user_id: string) {
    const scores = await userAffinityScores(user_id);
    const top = scores[0]?.messages ?? 0;
    return scores.map((score, index) => {
        const chance = probability(score.messages, top);
        return {
            other_user_id: score.other_user_id,
            user_segment: null,
            other_user_segment: null,
            is_friend: score.is_friend,
            dm_probability: chance,
            dm_rank: index + 1,
            vc_probability: 0,
            vc_rank: 0,
            server_message_probability: 0,
            server_message_rank: 0,
            communication_probability: chance,
            communication_rank: index + 1,
        };
    });
}

export async function userAffinitiesV1(user_id: string) {
    const scores = await userAffinityScores(user_id);
    return scores.map((score) => ({ user_id: score.other_user_id, affinity: score.messages + (score.is_friend ? 1 : 0) }));
}

export async function guildAffinities(user_id: string, now = Date.now()) {
    const rows: { guild_id: string; total: string | number }[] = await Message.createQueryBuilder("m")
        .select("m.guild_id", "guild_id")
        .addSelect("COUNT(m.id)", "total")
        .innerJoin("members", "member", "member.guild_id = m.guild_id AND member.id = :user_id", { user_id })
        .where("m.author_id = :user_id", { user_id })
        .andWhere("m.guild_id IS NOT NULL")
        .andWhere("m.timestamp > :since", { since: new Date(now - WINDOW_MS) })
        .groupBy("m.guild_id")
        .orderBy("total", "DESC")
        .limit(LIMIT)
        .getRawMany();
    return rows.map((row) => ({ guild_id: String(row.guild_id), affinity: Number(row.total) || 0 }));
}

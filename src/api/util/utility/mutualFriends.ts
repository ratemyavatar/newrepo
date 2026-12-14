import { Relationship } from "@spacebar/database";
import { RelationshipType } from "@spacebar/schemas";

const friendIds = async (user_id: string) =>
    new Set((await Relationship.find({ where: { from_id: user_id, type: RelationshipType.FRIEND }, select: { id: true, to_id: true } })).map((row) => row.to_id));

export async function mutualFriendIds(viewer: string, target: string) {
    const [mine, theirs] = await Promise.all([friendIds(viewer), friendIds(target)]);
    const ids = new Set([...mine].filter((id) => theirs.has(id)));
    ids.delete(viewer);
    ids.delete(target);
    return [...ids];
}

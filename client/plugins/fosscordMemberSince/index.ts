import definePlugin from "@utils/types";
import { FosscordAuthor } from "../fosscordCore/shared";

const createdAt = new Map<string, number>();

export default definePlugin({
    name: "FosscordMemberSince",
    description: "Shows the account creation date the server reports, so Member Since follows a changed creation date.",
    authors: [FosscordAuthor],
    required: true,
    remember(user: { id?: string; created_at?: string }) {
        if (!user?.id || !user.created_at) return;
        const time = Date.parse(user.created_at);
        if (Number.isFinite(time)) createdAt.set(String(user.id), time);
    },
    createdAt(id: unknown) {
        return typeof id === "string" ? createdAt.get(id) : undefined;
    },
    patches: [
        {
            find: "getNonTimestampBits:function",
            replacement: {
                match: /extractTimestamp:function\((\i)\)\{return (\i\.\i)\(\i\)\}/,
                replace: "extractTimestamp:function($1){return $self.createdAt($1)??$2($1)}",
            },
        },
        {
            find: "hasVerifiedEmailOrPhone(){",
            replacement: {
                match: /this\.labs=(\i)\.labs,/,
                replace: "$&$self.remember($1),",
            },
        },
    ],
});

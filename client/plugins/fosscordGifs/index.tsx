import definePlugin from "@utils/types";
import { RestAPI } from "@webpack/common";
import { FosscordAuthor } from "../fosscordCore/shared";

let provider = "tenor";

export default definePlugin({
    name: "FosscordGifs",
    description: "Sends GIF searches to whichever GIF service this server has set up.",
    authors: [FosscordAuthor],
    required: true,
    patches: [
        {
            find: '"GIF_PICKER_TRENDING_FETCH_SUCCESS",trendingCategories:',
            replacement: {
                match: /(GIFS_(?:SEARCH|SUGGEST|TRENDING|TRENDING_GIFS),query:\{)/g,
                replace: "$1provider:$self.provider(),",
            },
        },
    ],
    provider: () => provider,
    async start() {
        localStorage.removeItem("fosscord.gifProvider");
        try {
            const { body } = await RestAPI.get({ url: "/gifs/providers" });
            if (typeof body.defaultProvider === "string") provider = body.defaultProvider;
        } catch {}
    },
});

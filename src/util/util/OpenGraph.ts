import fs from "node:fs";
import path from "node:path";
import { Request } from "express";
import { ASSETS_FOLDER } from "./Constants";
import { Config } from "./Config";
import { appIconUrl, instanceName } from "./Branding";

export type OpenGraphPage = {
    title: string;
    description: string;
    url: string;
    image?: string;
    imageSize?: number;
    imageWidth?: number;
    imageHeight?: number;
    largeImage?: boolean;
    themeColor?: string;
};

type MarketingCard = { title: string; description: string; image: string | null; theme_color: string | null };

const CARD_FILE = path.join(ASSETS_FOLDER, "cache", "marketing", "card.json");
let card: { stamp: number; value: MarketingCard | null } | undefined;

const marketingCard = () => {
    const stamp = fs.statSync(CARD_FILE, { throwIfNoEntry: false })?.mtimeMs;
    if (stamp === undefined) return null;
    if (card?.stamp !== stamp) {
        try {
            card = { stamp, value: JSON.parse(fs.readFileSync(CARD_FILE, "utf8")) as MarketingCard };
        } catch {
            card = { stamp, value: null };
        }
    }
    return card.value;
};

const brandCard = (text: string) => text.replace(/\bDiscord\b/g, instanceName()).replace(/\bDISCORD\b/g, instanceName().toUpperCase());

const escapeAttribute = (text: string) => text.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const requestOrigin = (req: Request) => {
    const configured = Config.get().api.endpointPublic;
    if (configured && URL.canParse(configured)) return new URL(configured).origin;
    return `${req.protocol}://${req.get("host")}`;
};

export const instanceDescription = () => Config.get().general.instanceDescription?.trim() || "Chat, voice and encrypted DMs with your friends. Every feature is free.";

export const instancePage = (): OpenGraphPage => {
    const marketing = marketingCard();
    if (!marketing) return { title: instanceName(), description: instanceDescription(), url: "/" };
    return {
        title: brandCard(marketing.title),
        description: Config.get().general.instanceDescription?.trim() || brandCard(marketing.description),
        url: "/",
        ...(marketing.image ? { image: marketing.image, imageWidth: 1200, imageHeight: 630, largeImage: true } : {}),
        ...(marketing.theme_color ? { themeColor: marketing.theme_color } : {}),
    };
};

export const openGraphTags = (origin: string, { title, description, url, image, imageSize, imageWidth, imageHeight, largeImage, themeColor }: OpenGraphPage) => {
    const imageUrl = new URL(image ?? appIconUrl(512), origin).href;
    const size = image ? imageSize : 512;
    const width = imageWidth ?? size;
    const height = imageHeight ?? size;
    const property = (name: string, content: string) => `<meta property="${name}" content="${escapeAttribute(content)}">`;
    const named = (name: string, content: string) => `<meta name="${name}" content="${escapeAttribute(content)}">`;
    return [
        property("og:type", "website"),
        property("og:site_name", instanceName()),
        property("og:title", title),
        property("og:description", description),
        property("og:url", new URL(url, origin).href),
        property("og:image", imageUrl),
        ...(width && height ? [property("og:image:width", String(width)), property("og:image:height", String(height))] : []),
        named("description", description),
        named("twitter:card", largeImage ? "summary_large_image" : "summary"),
        ...(themeColor ? [named("theme-color", themeColor)] : []),
        named("twitter:title", title),
        named("twitter:description", description),
        named("twitter:image", imageUrl),
        `<link rel="alternate" type="application/json+oembed" href="${escapeAttribute(new URL(`/api/v9/oembed?url=${encodeURIComponent(new URL(url, origin).href)}`, origin).href)}">`,
    ].join("\n    ");
};

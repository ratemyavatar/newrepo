import fs from "node:fs";
import path from "node:path";
import { Categories, Guild, Invite } from "@spacebar/database";
import { Config, escapeHtml, instanceName, OpenGraphPage, openGraphTags, brandPage } from "@spacebar/util";

const ASSETS = path.join(__dirname, "..", "..", "..", "..", "assets");
const SLUG = /^(?:[a-z0-9-]{0,100}-)?(\d{15,20})$/;

export const webPagePublished = (guild: Guild) => guild.discovery_metadata?.is_published === true;

export const serverWebPageSlug = (guild: Guild) => {
    const name = guild.name
        .normalize("NFKD")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60);
    return name ? `${name}-${guild.id}` : guild.id;
};

export const guildIdFromSlug = (slug: string) => SLUG.exec(slug.toLowerCase())?.[1] ?? null;

const cdn = () => Config.get().cdn.endpointPublic?.replace(/\/+$/, "") ?? "";

const joinPath = async (guild: Guild) => {
    if (guild.vanity_url_code) return `/invite/${encodeURIComponent(guild.vanity_url_code)}`;
    const invite = await Invite.findOne({
        where: { guild_id: guild.id, max_age: 0, max_uses: 0, temporary: false },
        order: { created_at: "DESC" },
        select: { code: true },
    }).catch(() => null);
    return invite ? `/invite/${encodeURIComponent(invite.code)}` : `/channels/${guild.id}`;
};

export const serverWebPageResponse = async (guild: Guild, origin: string) => {
    const category = guild.primary_category_id ? await Categories.findOne({ where: { id: guild.primary_category_id } }) : null;
    const metadata = guild.discovery_metadata;
    return {
        data: {
            id: guild.id,
            name: guild.name,
            description: guild.description ?? null,
            icon: guild.icon ?? null,
            splash: guild.splash ?? null,
            discovery_splash: guild.discovery_splash ?? null,
            banner: guild.banner ?? null,
            features: guild.features,
            vanity_url_code: guild.vanity_url_code ?? null,
            approximate_member_count: guild.member_count ?? 1,
            approximate_presence_count: await Guild.countOnlineMembers(guild.id),
            primary_category: category?.toJSON() ?? null,
            keywords: metadata?.keywords ?? [],
            reasons_to_join: metadata?.reasons_to_join ?? [],
            social_links: metadata?.social_links ?? [],
            about: metadata?.about ?? null,
            is_published: webPagePublished(guild),
            subscription_listings: [],
        },
        seo: {
            canonical_url: `${origin}/servers/${serverWebPageSlug(guild)}`,
            title: `${guild.name} | ${instanceName()} Server`,
            description: guild.description?.trim() || `Join ${guild.name} on ${instanceName()}.`,
        },
    };
};

const imageUrl = (guild: Guild) => {
    if (guild.discovery_splash) return `${cdn()}/discovery-splashes/${guild.id}/${guild.discovery_splash}.jpg?size=1024`;
    if (guild.splash) return `${cdn()}/splashes/${guild.id}/${guild.splash}.jpg?size=1024`;
    if (guild.banner) return `${cdn()}/banners/${guild.id}/${guild.banner}.png?size=1024`;
    return null;
};

const initials = (name: string) =>
    name
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => [...word][0])
        .join("")
        .slice(0, 5);

const socialLabel = (url: string) => {
    try {
        return new URL(url).hostname.replace(/^www\./, "");
    } catch {
        return url;
    }
};

export const renderServerWebPage = async (origin: string, guild: Guild) => {
    const name = instanceName();
    const response = await serverWebPageResponse(guild, origin);
    const { data } = response;
    const icon = guild.icon ? `${cdn()}/icons/${guild.id}/${guild.icon}.png?size=256` : null;
    const cover = imageUrl(guild);
    const preview: OpenGraphPage = {
        title: response.seo.title,
        description: response.seo.description,
        url: `/servers/${serverWebPageSlug(guild)}`,
        ...(cover ? { image: cover, imageWidth: 1024, imageHeight: 576, largeImage: true } : icon ? { image: icon, imageSize: 256 } : {}),
    };
    const reasons = data.reasons_to_join
        .filter((reason) => reason.reason?.trim())
        .map((reason) => `<li>${reason.emoji_name && !reason.emoji_id ? `<span aria-hidden="true">${escapeHtml(reason.emoji_name)}</span>` : ""}${escapeHtml(reason.reason)}</li>`)
        .join("");
    const socials = (data.social_links ?? [])
        .filter((link) => /^https?:\/\//i.test(link))
        .map((link) => `<li><a class="link" href="${escapeHtml(link)}" rel="nofollow noopener" target="_blank">${escapeHtml(socialLabel(link))}</a></li>`)
        .join("");
    const sections = [
        data.about?.trim() ? `<section><h2>About</h2><p class="about">${escapeHtml(data.about.trim())}</p></section>` : "",
        reasons ? `<section><h2>Reasons to join</h2><ul class="reasons">${reasons}</ul></section>` : "",
        socials ? `<section><h2>Links</h2><ul class="socials">${socials}</ul></section>` : "",
    ].join("");
    return brandPage(fs.readFileSync(path.join(ASSETS, "public", "server-page.html"), "utf8"))
        .replace("__OPEN_GRAPH__", openGraphTags(origin, preview))
        .replace("__CANONICAL__", escapeHtml(response.seo.canonical_url))
        .replace("__COVER__", cover ? `<img class="cover" src="${escapeHtml(cover)}" alt="" />` : `<div class="cover"></div>`)
        .replace("__SERVER_ICON__", icon ? `<img class="icon" src="${escapeHtml(icon)}" alt="" />` : `<div class="icon">${escapeHtml(initials(guild.name))}</div>`)
        .replace("__CATEGORY__", data.primary_category ? `<p class="category">${escapeHtml(data.primary_category.name)}</p>` : "")
        .replace("__DESCRIPTION__", guild.description?.trim() ? `<p class="description">${escapeHtml(guild.description.trim())}</p>` : "")
        .replace("__ONLINE__", data.approximate_presence_count.toLocaleString("en-US"))
        .replace("__MEMBERS__", data.approximate_member_count.toLocaleString("en-US"))
        .replace("__SECTIONS__", sections)
        .replaceAll("__JOIN_HREF__", escapeHtml(await joinPath(guild)))
        .replaceAll("__SERVER_NAME__", escapeHtml(guild.name))
        .replaceAll("__SITE_NAME__", escapeHtml(name));
};

export const publishedGuildFromSlug = async (slug: string) => {
    const id = guildIdFromSlug(slug);
    if (!id) return null;
    const guild = await Guild.findOne({ where: { id } }).catch(() => null);
    return guild && webPagePublished(guild) ? guild : null;
};

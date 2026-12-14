const path = require("node:path");
const fs = require("node:fs/promises");
const { createHash } = require("node:crypto");
const cheerio = require("cheerio");

const PAGE_URL = process.env.MARKETING_PAGE_URL || "https://discord.com/";
const OUTPUT = path.resolve(process.env.MARKETING_CACHE_PATH || path.join(__dirname, "..", "assets", "cache", "marketing"));
const FILES = path.join(OUTPUT, "files");
const PUBLIC_PREFIX = "/marketing/";
const USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const ASSET_HOSTS = new Set(["cdn.prod.website-files.com", "d3e54v103j8qbb.cloudfront.net", "discord.com"]);
const KEPT_SCRIPTS = [/jquery-[\d.]+\.min/, /\/js\/discord-2022\./, /\/w\/assets\/[^/]+\/styles\.js$/];
const NAME = "__INSTANCE_NAME__";
const POLICIES = { Terms: "/terms", Privacy: "/privacy", Guidelines: "/guidelines" };

const downloads = new Map();

const fetchOk = async (url) => {
    const res = await fetch(url, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    return res;
};

const assetUrl = (raw, base) => {
    if (!raw || /^(?:data|blob|mailto|tel|javascript):|^#/.test(raw.trim())) return null;
    let url;
    try {
        url = new URL(raw.trim(), base);
    } catch {
        return null;
    }
    if (!ASSET_HOSTS.has(url.hostname)) return null;
    if (url.hostname === "discord.com" && !/^\/(?:w\/assets|webflow-scripts|assets)\//.test(url.pathname)) return null;
    return url;
};

const localName = (url) => {
    const ext = (decodeURIComponent(url.pathname).match(/\.[a-z0-9]{2,5}$/i)?.[0] ?? "").toLowerCase();
    return createHash("sha1").update(url.href).digest("hex").slice(0, 20) + ext;
};

const download = (url) => {
    if (!downloads.has(url.href))
        downloads.set(
            url.href,
            (async () => {
                const name = localName(url);
                const res = await fetchOk(url.href);
                let body = Buffer.from(await res.arrayBuffer());
                if (name.endsWith(".css")) body = Buffer.from(await rewriteCss(body.toString("utf8"), url));
                await fs.writeFile(path.join(FILES, name), body);
                return PUBLIC_PREFIX + name;
            })().catch((error) => {
                console.warn(`[marketing] skipped ${url.href}: ${error.message}`);
                return null;
            }),
        );
    return downloads.get(url.href);
};

const localize = async (raw, base) => {
    const url = assetUrl(raw, base);
    return url ? ((await download(url)) ?? raw) : raw;
};

const CSS_URL = /url\(\s*(['"]?)((?:\\.|[^'")\\])+)\1\s*\)/g;

const rewriteCss = async (css, base) => {
    const found = [...css.matchAll(CSS_URL)];
    const mapped = await Promise.all(found.map(([, , raw]) => localize(raw.replace(/\\(.)/g, "$1"), base)));
    let index = 0;
    return css.replace(CSS_URL, () => `url("${mapped[index++]}")`);
};

const brandText = (text) => text.replace(/\bDiscord\b/g, NAME).replace(/\bDISCORD\b/g, NAME);

const strip = ($) => {
    $("script").each((_, element) => {
        const script = $(element);
        const src = script.attr("src");
        if (src ? !KEPT_SCRIPTS.some((pattern) => pattern.test(src)) : !/w-mod-/.test(script.html() ?? "")) script.remove();
    });
    $("*")
        .contents()
        .filter((_, node) => node.type === "comment")
        .remove();
    $("[integrity]").removeAttr("integrity");
    $("[crossorigin]").removeAttr("crossorigin");
    $("audio").remove();
    $("noscript, iframe, link[rel=preconnect], link[rel=canonical], link[rel~=icon], link[rel=apple-touch-icon], link[rel=alternate]").remove();
    $("meta").each((_, element) => {
        const meta = $(element);
        if (!meta.attr("charset") && meta.attr("name") !== "viewport") meta.remove();
    });
    $("title").remove();

    $(".skip-link").attr("href", "#main");
    $("header.nav .nav_link, header.nav .nav_link_dropdown, header.nav [class*='dropdown'], header.nav .nav_burger_trigger, header.nav .nav_burger_close").remove();
    $("header.nav .download-button, header.nav .menu-button-login").remove();
    $(".login-button-js").attr("href", "/login").removeClass("login-button-js").text("Log In");
    $(".nav_brand").attr("href", "/");

    $(".banner-top, .home--section7").remove();
    $(".hero_button-l").remove();
    $(".hero_button-r").attr("href", "/app").removeClass("hide-mobile-portrait").removeAttr("data-track-nav").text(`Open ${NAME} in your browser`);
    $(".discord_banner .button-bl")
        .attr("href", "/app")
        .removeAttr("data-track-download")
        .removeClass("download-button download-other")
        .empty()
        .append(`<div>Open ${NAME} in your browser</div>`);

    $(".footer_new .dropdown-footer").each((_, element) => {
        const group = $(element);
        if (!/Policies/.test(group.find(".dropdown-toggle-footer").text())) return void group.remove();
        group.find("a").each((_, link) => {
            const target = POLICIES[$(link).text().trim()];
            if (target) $(link).attr("href", target);
            else $(link).remove();
        });
    });
    $(".footer_new h3.desktop-only-footer-title").each((_, element) => {
        if ($(element).text().trim() !== "Policies") $(element).remove();
    });
    $(".footer_new .p-footer").each((_, element) => {
        const label = $(element);
        if (/Language|Social/.test(label.text())) label.parent().children().not(label.parent().children().has(".footer-logo-link")).remove();
    });
    $(".footer_new select, .footer_new [class*='language'], .footer_new [class*='social']").remove();

    $("[data-track-download], [data-track-nav]").removeAttr("data-track-download data-track-nav");
    $("a[href]").each((_, element) => {
        const link = $(element);
        const href = link.attr("href");
        if (/^(?:https?:)?\/\/(?:[\w-]+\.)?discord(?:app)?\.(?:com|gg)\b/.test(href)) link.attr("href", "/");
    });
};

const brand = ($) => {
    $("header.nav .nav_brand").first().empty().append(`<span class="gacord-wordmark"><img src="${PUBLIC_PREFIX}symbol.svg" alt=""><span>${NAME}</span></span>`);
    $(".footer_new .container_word").empty().append(`<div class="gacord-footer-word">${NAME}</div>`);
    $(".footer-logo-link img").attr("alt", `${NAME} Home`);
    const walk = (node) => {
        for (const child of node.children ?? []) {
            if (child.type === "text") child.data = brandText(child.data);
            else if (child.type === "tag" && !["script", "style"].includes(child.name)) {
                for (const attr of ["alt", "aria-label", "title"]) if (child.attribs?.[attr]) child.attribs[attr] = brandText(child.attribs[attr]);
                walk(child);
            }
        }
    };
    walk($.root()[0]);
    $("head").append(
        `<style>.gacord-wordmark{display:flex;align-items:center;gap:10px;color:#fff;font-family:"Abcgintodiscordnord","Abcgintonord 800",sans-serif;font-weight:800;font-size:22px;line-height:1;white-space:nowrap}.gacord-wordmark img{width:34px;height:auto}.gacord-footer-word{color:#eef0ff;font-family:"Abcgintodiscordnord","Abcgintonord 800",sans-serif;font-weight:800;font-size:21vw;line-height:.85;letter-spacing:-.02em;text-align:center;white-space:nowrap;padding-top:2vw}</style>`,
    );
};

const localizeAll = async ($, base) => {
    const jobs = [];
    const swap = (element, attr, list = false) => {
        const value = $(element).attr(attr);
        if (!value) return;
        if (list) {
            jobs.push(
                Promise.all(
                    value.split(/\s*,\s*/).map(async (part) => {
                        const [raw, ...rest] = part.trim().split(/\s+/);
                        return [await localize(raw, base), ...rest].join(" ");
                    }),
                ).then((parts) => $(element).attr(attr, parts.join(", "))),
            );
        } else jobs.push(localize(value, base).then((local) => $(element).attr(attr, local)));
    };
    $("link[href]").each((_, e) => swap(e, "href"));
    $("script[src], img[src], source[src], video[src], audio[src]").each((_, e) => swap(e, "src"));
    $("img[srcset], source[srcset]").each((_, e) => swap(e, "srcset", true));
    $("video[poster]").each((_, e) => swap(e, "poster"));
    $("[data-src]").each((_, e) => swap(e, "data-src"));
    $("[data-json-url]").each((_, e) => swap(e, "data-json-url"));
    $("[data-poster-url]").each((_, e) => swap(e, "data-poster-url"));
    $("[data-video-urls]").each((_, e) => swap(e, "data-video-urls", true));
    $("[style*='url(']").each((_, element) => jobs.push(rewriteCss($(element).attr("style"), base).then((style) => $(element).attr("style", style))));
    $("style").each((_, element) => jobs.push(rewriteCss($(element).html() ?? "", base).then((css) => $(element).html(css))));
    await Promise.all(jobs);
};

const main = async () => {
    await fs.rm(OUTPUT, { recursive: true, force: true });
    await fs.mkdir(FILES, { recursive: true });
    const html = await (await fetchOk(PAGE_URL)).text();
    const $ = cheerio.load(html);
    const card = {
        title: $("title").first().text().trim(),
        description: $('meta[name="description"]').attr("content")?.trim() ?? "",
        image: $('meta[property="og:image"]').attr("content") ?? null,
        theme_color: $('meta[name="theme-color"]').attr("content") ?? null,
    };
    strip($);
    const symbol = assetUrl("https://cdn.prod.website-files.com/6257adef93867e50d84d30e2/66e278299a53f5bf88615e90_Symbol.svg", PAGE_URL);
    await fs.writeFile(path.join(FILES, "symbol.svg"), Buffer.from(await (await fetchOk(symbol.href)).arrayBuffer()));
    brand($);
    await localizeAll($, PAGE_URL);
    $("head").append('<link rel="icon" href="/favicon.ico">__OPEN_GRAPH__');
    await fs.writeFile(path.join(OUTPUT, "index.html"), $.html());
    if (card.image) {
        const image = await fetchOk(assetUrl(card.image, PAGE_URL).href);
        const extension = path.extname(new URL(card.image).pathname) || ".jpg";
        await fs.writeFile(path.join(FILES, `og-image${extension}`), Buffer.from(await image.arrayBuffer()));
        card.image = `${PUBLIC_PREFIX}og-image${extension}`;
    }
    await fs.writeFile(path.join(OUTPUT, "card.json"), JSON.stringify(card, null, 4));
    const saved = (await Promise.all(downloads.values())).filter(Boolean).length;
    console.log(`[marketing] saved the homepage and ${saved} of ${downloads.size} files to ${path.relative(process.cwd(), OUTPUT)}`);
};

main().catch((error) => {
    console.error("[marketing] could not fetch the homepage:", error);
    process.exitCode = 1;
});

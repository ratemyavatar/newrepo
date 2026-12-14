#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DEFAULTS = {
    catalog: "https://raw.githubusercontent.com/pervertir/SillyTavern-Discord/main/assets/collectibles/catalog.json",
    decorations: "https://raw.githubusercontent.com/XLawXD0/api-decorations-profile/main/data/decorations.json",
    effects: "https://raw.githubusercontent.com/XLawXD0/api-decorations-profile/main/data/profile_effects.json",
    categories: "https://raw.githubusercontent.com/happyendermangit/discarchives/main/src/collectibles/collectibles.js",
};
const JSON5 = createRequire(import.meta.url)("json5");
const COLLECTIBLES_APP = "1096190356233670716";
const CDN = "https://cdn.discordapp.com/";
const SHOP = `${CDN}media/v1/collectibles-shop/`;
const EPOCH = 1420070400000n;
const BURST_MS = 6 * 3600 * 1000;
const FREE = { country_prices: { country_code: "US", prices: [{ amount: 0, currency: "usd", exponent: 2 }] } };
const STYLES = { background_colors: [2829099, 1973790], button_colors: [5793266, 5793266], confetti_colors: [5793266, 16777215, 15418782, 5763719, 16705372] };
const TYPES = { decoration: 0, effect: 1, nameplate: 2, frame: 3 };
const DESCRIPTIONS = {
    decoration: "Give your avatar a new look.",
    effect: "Show this effect when others view your profile.",
    nameplate: "Add some flair to your name in the member list and DMs.",
    frame: "Frame your profile in style.",
};

const args = Object.fromEntries(
    process.argv
        .slice(2)
        .map((arg) => arg.match(/^--([a-z-]+)=(.*)$/))
        .filter(Boolean)
        .map(([, key, value]) => [key, value]),
);
const out = args.out ?? path.join(ROOT, "assets");

const readJson = async (source) => {
    if (!source) return null;
    if (existsSync(source)) return JSON.parse(readFileSync(source, "utf8"));
    const res = await fetch(source);
    if (!res.ok) throw new Error(`${source}: ${res.status}`);
    return res.json();
};
const readText = async (source) => {
    if (existsSync(source)) return readFileSync(source, "utf8");
    const res = await fetch(source);
    if (!res.ok) throw new Error(`${source}: ${res.status}`);
    return res.text();
};
const arrayLiteral = (text, name) => {
    const start = text.indexOf("[", text.indexOf(`const ${name}`));
    let depth = 0;
    let quote = null;
    for (let i = start; i < text.length; i++) {
        const c = text[i];
        if (quote) {
            if (c === "\\") i++;
            else if (c === quote) quote = null;
        } else if (c === '"' || c === "'" || c === "`") quote = c;
        else if (c === "[" || c === "{") depth++;
        else if ((c === "]" || c === "}") && --depth === 0) return text.slice(start, i + 1);
    }
    throw new Error(`no ${name} array`);
};
const readCategories = async (source) => JSON5.parse(arrayLiteral(await readText(source), "collectibles").replace(/^(\s+)(\d+):/gm, '$1"$2":'));
const optional = (source, read = readJson) =>
    read(source).catch((e) => {
        console.warn(`skipping collection names: ${e.message}`);
        return null;
    });

const created = (sku) => Number((BigInt(sku) >> 22n) + EPOCH);
const content = (file) => (/^https?:/.test(file) ? file : file.startsWith("@") ? `${CDN}assets/content/${file.slice(1)}` : `${SHOP}${file}`);
const key = (name) =>
    name
        .toLowerCase()
        .replace(/\s*\(.*?\)\s*/g, " ")
        .replace(/\s+/g, " ")
        .trim();

const [catalog, decorationNames, effectNames, realCategories] = await Promise.all([
    readJson(args.catalog ?? DEFAULTS.catalog),
    optional(args.decorations ?? DEFAULTS.decorations),
    optional(args.effects ?? DEFAULTS.effects),
    optional(args.categories ?? DEFAULTS.categories, readCategories),
]);
const appAsset = (id) => (id ? `${CDN}app-assets/${COLLECTIBLES_APP}/${id}.png` : null);
const real = (realCategories ?? []).filter((category) => category.name !== "Uncategorized" && category.products?.length);
const realProducts = new Map();
for (const category of real) for (const product of category.products) realProducts.set(product.sku_id, { category, product });

const items = [
    ...(catalog.decoration ?? []).map(([sku_id, name, asset]) => ({ kind: "decoration", sku_id, name, item: { type: 0, sku_id, asset, label: name } })),
    ...(catalog.nameplate ?? []).map(([sku_id, name, asset, palette]) => ({ kind: "nameplate", sku_id, name, item: { type: 2, sku_id, asset, label: name, palette } })),
    ...(catalog.effect ?? []).map(([sku_id, name, still, layers]) => ({
        kind: "effect",
        sku_id,
        name,
        item: {
            type: 1,
            sku_id,
            title: name,
            description: DESCRIPTIONS.effect,
            accessibilityLabel: name,
            animationType: 0,
            thumbnailPreviewSrc: content(still),
            reducedMotionSrc: content(still),
            effects: layers.map(([src, loop, duration, start, loopDelay, zIndex, random]) => ({
                src: content(src),
                loop: !!loop,
                height: 880,
                width: 450,
                duration,
                start,
                loopDelay,
                position: { x: 0, y: 0 },
                zIndex,
                randomizedSources: random.map((x) => ({ src: content(x) })),
            })),
        },
    })),
    ...(catalog.frame ?? []).map(([sku_id, name, , inner_width, overflow_top, overflow_bottom, overflow_horizontal, layers]) => ({
        kind: "frame",
        sku_id,
        name,
        item: {
            type: 3,
            sku_id,
            label: name,
            layers: layers.map(([id, type, order, anchor]) => ({ id, type, order, anchor, responsive: false })),
            inner_width,
            overflow_top,
            overflow_bottom,
            overflow_horizontal,
        },
    })),
];
const known = new Set(items.map((entry) => entry.sku_id));
for (const [sku_id, { product }] of realProducts) {
    const item = product.items?.[0];
    if (known.has(sku_id) || product.items?.length !== 1 || item?.type !== 0 || !item.asset) continue;
    items.push({ kind: "decoration", sku_id, name: product.name, item: { type: 0, sku_id, asset: item.asset, label: item.label ?? product.name } });
}
items.sort((a, b) => (BigInt(a.sku_id) < BigInt(b.sku_id) ? -1 : 1));

const bySku = new Map();
for (const entry of effectNames ?? []) if (entry.item_id && entry.collection) bySku.set(String(entry.item_id), entry.collection);
const byName = new Map();
for (const entry of decorationNames ?? []) {
    const collection = entry.collections?.[0];
    if (!collection) continue;
    for (const name of [entry.name, ...(entry.aliases ?? [])]) {
        const k = key(name);
        byName.set(k, byName.has(k) && byName.get(k) !== collection ? null : collection);
    }
}
const realByName = new Map(real.map((category) => [key(category.name), category]));
for (const entry of items) {
    entry.real = realProducts.get(entry.sku_id);
    if (entry.real) {
        entry.collection = entry.real.category.name;
        continue;
    }
    entry.collection = bySku.get(entry.sku_id) ?? (entry.kind === "decoration" ? byName.get(key(entry.name)) : undefined) ?? undefined;
}

const bursts = [];
for (const entry of items) {
    const last = bursts.at(-1);
    if (last && created(entry.sku_id) - created(last.at(-1).sku_id) <= BURST_MS) last.push(entry);
    else bursts.push([entry]);
}
for (const burst of bursts) {
    const votes = new Map();
    for (const entry of burst) if (entry.collection) votes.set(entry.collection, (votes.get(entry.collection) ?? 0) + 1);
    const winner = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
    for (const entry of burst) entry.collection ??= winner;
    for (const entry of burst) entry.burst = burst;
}

const month = (sku) => new Date(created(sku)).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const groups = new Map();
for (const entry of items) {
    const name = entry.collection ?? `Released ${month(entry.burst[0].sku_id)}`;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(entry);
}

const product = (entry, category_sku_id) => ({
    sku_id: entry.sku_id,
    store_listing_id: entry.real?.product.store_listing_id ?? entry.sku_id,
    name: entry.real?.product.name ?? entry.name,
    summary: entry.real?.product.summary || DESCRIPTIONS[entry.kind],
    styles: entry.real?.product.styles ?? STYLES,
    preview_assets: null,
    items: [entry.item],
    type: TYPES[entry.kind],
    premium_type: 0,
    unpublished_at: null,
    category_sku_id,
    prices: { 0: FREE, 4: FREE },
    google_sku_ids: {},
    is_first_party: true,
});

const categories = [...groups].map(([name, entries]) => {
    const source = realByName.get(key(name));
    const sku_id = source?.sku_id ?? (BigInt(entries[0].sku_id) - 1n).toString();
    const products = entries.map((entry) => product(entry, sku_id));
    const banner = appAsset(source?.banner);
    return {
        sku_id,
        store_listing_id: source?.store_listing_id ?? sku_id,
        name: source?.name ?? name,
        summary: source?.summary ?? "",
        styles: source?.styles ?? STYLES,
        hero_ranking: products.slice(0, 20).map((x) => x.sku_id),
        products,
        logo_url: appAsset(source?.logo),
        hero_logo_url: appAsset(source?.logo),
        hero_banner_url: banner,
        catalog_banner_url: banner,
        featured_block_url: banner,
        mobile_banner_url: appAsset(source?.mobile_banner),
        mobile_bg_url: appAsset(source?.mobile_bg),
        pdp_bg_url: appAsset(source?.pdp_bg),
        unpublished_at: null,
    };
});

const effects = items.filter((x) => x.kind === "effect").map((x) => x.item);
writeFileSync(path.join(out, "collectibles.json"), JSON.stringify(categories));
writeFileSync(path.join(out, "profile-effects.json"), JSON.stringify(effects));
const count = (kind) => items.filter((x) => x.kind === kind).length;
const named = categories.filter((x) => !x.name.startsWith("Released ")).length;
const art = categories.filter((x) => x.hero_banner_url).length;
console.log(
    `wrote ${categories.length} categories (${named} named collections, ${art} with Discord's banners) with ${count("decoration")} decorations, ${count("effect")} effects, ${count("nameplate")} nameplates and ${count("frame")} frames to ${out}`,
);

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const [harPath, outDir = path.join(import.meta.dir, "..", "..", "assets")] = process.argv.slice(2);
if (!harPath) {
    console.error("usage: bun scripts/ops/shop-catalog-from-har.mjs <recording.har> [output-directory]");
    process.exit(1);
}

const bodyOf = (entry) => {
    const content = entry.response?.content;
    if (!content?.text) return null;
    const text = content.encoding === "base64" ? Buffer.from(content.text, "base64").toString("utf8") : content.text;
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
};

const apiPath = (url) => {
    try {
        const { hostname, pathname } = new URL(url);
        if (hostname !== "discord.com" && !hostname.endsWith(".discord.com")) return null;
        return pathname.replace(/^\/api\/v\d+/, "");
    } catch {
        return null;
    }
};

const har = JSON.parse(readFileSync(harPath, "utf8"));
const categories = new Map();
const effects = new Map();
const seen = new Set();

for (const entry of har.log?.entries ?? []) {
    const route = apiPath(entry.request?.url ?? "");
    if (!route || entry.response?.status !== 200) continue;

    if (route.startsWith("/collectibles-categories")) {
        const body = bodyOf(entry);
        const list = Array.isArray(body) ? body : Array.isArray(body?.categories) ? body.categories : null;
        if (!list) continue;
        seen.add(route);
        for (const category of list) {
            if (!category?.sku_id) continue;
            const known = categories.get(category.sku_id);
            if (!known || (category.products?.length ?? 0) > (known.products?.length ?? 0)) categories.set(category.sku_id, category);
        }
    }

    const body = route.includes("profile-effects") || route.startsWith("/collectibles") ? bodyOf(entry) : null;
    const configs = Array.isArray(body?.profile_effect_configs) ? body.profile_effect_configs : null;
    if (configs) {
        seen.add(route);
        for (const config of configs) if (config?.sku_id) effects.set(config.sku_id, config);
    }
}

if (!categories.size) {
    console.error("No collectibles-categories response with a body was found. Record the HAR with DevTools open before opening the Shop.");
    process.exit(1);
}

const write = (name, value) => {
    const file = path.join(outDir, name);
    writeFileSync(file, `${JSON.stringify(value)}\n`);
    console.log(`wrote ${file}`);
};

write("collectibles.json", [...categories.values()]);
if (effects.size) write("profile-effects.json", [...effects.values()]);

const products = [...categories.values()].reduce((sum, category) => sum + (category.products?.length ?? 0), 0);
console.log(`${categories.size} categories, ${products} products, ${effects.size} profile effect configs, from ${[...seen].sort().join(", ")}`);
if (!effects.size) console.log("No profile effect configs were found. Profile effects whose items already carry their effects still work.");

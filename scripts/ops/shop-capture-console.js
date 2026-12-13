(() => {
    const wanted = (url) => /\/api\/v\d+\/(collectibles-categories|user-profile-effects|collectibles-products\/)/.test(String(url));
    const capture = (window.__shopCapture ??= { categories: new Map(), effects: new Map(), products: new Map(), urls: new Set() });

    const record = (url, body) => {
        if (!body || typeof body !== "object") return;
        const path = new URL(String(url), location.origin).pathname;
        capture.urls.add(path);
        const categories = Array.isArray(body) ? body : Array.isArray(body.categories) ? body.categories : null;
        if (path.includes("collectibles-categories") && categories)
            for (const category of categories) {
                const known = capture.categories.get(category?.sku_id);
                if (category?.sku_id && (!known || (category.products?.length ?? 0) > (known.products?.length ?? 0))) capture.categories.set(category.sku_id, category);
            }
        if (Array.isArray(body.profile_effect_configs)) for (const config of body.profile_effect_configs) if (config?.sku_id) capture.effects.set(config.sku_id, config);
        if (path.includes("collectibles-products/") && body.sku_id) capture.products.set(body.sku_id, body);
        console.log(`[shop capture] ${path}: ${capture.categories.size} categories, ${capture.effects.size} effect configs, ${capture.products.size} products`);
    };

    if (!window.__shopCaptureInstalled) {
        window.__shopCaptureInstalled = true;
        const open = XMLHttpRequest.prototype.open;
        XMLHttpRequest.prototype.open = function (method, url, ...rest) {
            if (wanted(url))
                this.addEventListener("load", () => {
                    try {
                        record(url, this.responseType === "json" ? this.response : JSON.parse(this.responseText));
                    } catch {}
                });
            return open.call(this, method, url, ...rest);
        };
        const nativeFetch = window.fetch;
        window.fetch = async function (input, init) {
            const response = await nativeFetch.call(this, input, init);
            const url = typeof input === "string" ? input : input?.url;
            if (wanted(url))
                response
                    .clone()
                    .json()
                    .then((body) => record(url, body))
                    .catch(() => {});
            return response;
        };
    }

    const download = (name, value) => {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([JSON.stringify(value)], { type: "application/json" }));
        link.download = name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    };

    window.downloadShop = () => {
        if (!capture.categories.size)
            return console.warn(
                "[shop capture] nothing captured yet. Open User Settings, then Edit Profiles. If you opened it before pasting this, reload the page, paste this again and open it once.",
            );
        const categories = [...capture.categories.values()];
        const known = new Set(categories.flatMap((category) => (category.products ?? []).map((product) => product.sku_id)));
        const extra = [...capture.products.values()].filter((product) => !known.has(product.sku_id));
        if (extra.length) categories.push({ sku_id: "0", name: "Other", summary: "", products: extra });
        download("collectibles.json", categories);
        if (capture.effects.size) setTimeout(() => download("profile-effects.json", [...capture.effects.values()]), 500);
        console.log(`[shop capture] saved ${categories.length} categories${capture.effects.size ? ` and ${capture.effects.size} effect configs` : ""}`);
    };

    console.log("[shop capture] listening. Open User Settings, then Edit Profiles, then run downloadShop()");
})();

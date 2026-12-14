import { CollectibleCategory, CollectibleItemType, CollectibleProduct, Collectibles, Snowflake } from "@spacebar/util";

export const COLLECTIBLES_APPLICATION_ID = "1096190356233670716";
const PRODUCT_LINE_COLLECTIBLES = 7;
const SKU_TYPE_DURABLE = 2;
const SKU_TYPE_BUNDLE = 4;
const VARIANT_OPTION = "Variant";

const createdAt = (id: string) => {
    try {
        return new Date(Snowflake.deconstruct(id).timestamp).toISOString();
    } catch {
        return new Date(0).toISOString();
    }
};

const storefrontItem = (product: CollectibleProduct) => {
    const item = product.items?.[0];
    if (!item || product.type === CollectibleItemType.BUNDLE || product.type === CollectibleItemType.VARIANTS_GROUP) return null;
    const { sku_id, ...rest } = item;
    return { ...rest, id: item.id ?? sku_id, type: item.type };
};

const previewAssetPaths = (product: CollectibleProduct) => {
    const assets = product.preview_assets as Record<string, string | null> | null | undefined;
    if (!assets) return null;
    return {
        fg_static: assets.fg_static ?? assets.fgStatic ?? null,
        fg_video: assets.fg_video ?? assets.fgVideo ?? null,
        fg_animated: assets.fg_animated ?? assets.fgAnimated ?? null,
        bg_static: assets.bg_static ?? assets.bgStatic ?? null,
        bg_animated: assets.bg_animated ?? assets.bgAnimated ?? null,
    };
};

const storefrontSku = (product: CollectibleProduct, productId: string, variant?: { label: string; value: string }): Record<string, unknown> => {
    const bundled = product.type === CollectibleItemType.BUNDLE ? (product.bundled_products ?? []) : [];
    return {
        id: product.sku_id,
        type: bundled.length ? SKU_TYPE_BUNDLE : SKU_TYPE_DURABLE,
        application_id: COLLECTIBLES_APPLICATION_ID,
        product_line: PRODUCT_LINE_COLLECTIBLES,
        product_id: productId,
        name: product.name,
        summary: (product.summary as string | undefined) ?? "",
        description: (product.summary as string | undefined) ?? "",
        prices: product.prices ?? {},
        premium: false,
        flags: 0,
        slug: product.sku_id,
        locales: ["en-US"],
        available_regions: [],
        features: [],
        genres: [],
        dependent_sku_id: null,
        release_date: null,
        show_age_gate: false,
        restricted: false,
        exclusive: false,
        deleted: false,
        google_sku_ids: product.google_sku_ids ?? {},
        eligible_offers: [],
        preview_asset_paths: previewAssetPaths(product),
        bundled_sku_ids: bundled.map((x) => x.sku_id),
        bundled_skus: bundled.map((x) => storefrontSku(x, x.sku_id)),
        selected_options: variant ? [{ option_name: VARIANT_OPTION, option_value: variant.label }] : [],
        tenant_metadata: {
            collectibles: {
                type: product.type,
                item: storefrontItem(product),
                category_sku_id: product.category_sku_id ?? null,
                premium_type: (product.premium_type as number | undefined) ?? 0,
                is_first_party: product.is_first_party !== false,
                ...(variant ? { option_selector_display_value: variant.value } : {}),
            },
        },
    };
};

export const storefrontProduct = (product: CollectibleProduct, category?: CollectibleCategory) => {
    const variants = product.type === CollectibleItemType.VARIANTS_GROUP ? (product.variants ?? []) : [];
    const skus = variants.length
        ? variants.map((variant) =>
              storefrontSku({ ...variant, category_sku_id: variant.category_sku_id ?? product.category_sku_id }, product.sku_id, {
                  label: String(variant.variant_label ?? variant.name),
                  value: String(variant.variant_value ?? ""),
              }),
          )
        : [storefrontSku(product, product.sku_id)];
    const created = createdAt(product.sku_id);
    return {
        id: product.sku_id,
        sku_ids: skus.map((sku) => sku.id as string),
        name: variants.length ? String(product.base_variant_name ?? product.name) : product.name,
        summary: (product.summary as string | undefined) ?? "",
        options: variants.length ? [{ name: VARIANT_OPTION, option_values: skus.map((sku) => (sku.selected_options as { option_value: string }[])[0].option_value) }] : [],
        created_at: created,
        updated_at: created,
        skus,
        tenant_metadata: {
            collectibles: {
                primary_collection_id: product.category_sku_id ?? category?.sku_id ?? null,
                primary_collection_styles: product.styles ?? category?.styles ?? null,
                primary_collection_pdp_bg_url: (category?.pdp_bg_url as string | null | undefined) ?? null,
                primary_collection_will_unpublish_at: null,
                badge_override: product.badge_override ?? null,
                hide_badge: product.hide_badge === true,
            },
        },
    };
};

export const storefrontProductsForSkus = async (skuIds: string[]) => {
    const categories = new Map((await Collectibles.builtinCategories()).map((category) => [category.sku_id, category]));
    for (const category of await Collectibles.categories()) categories.set(category.sku_id, category);
    const seen = new Set<string>();
    const products = [];
    for (const skuId of skuIds) {
        const product = await Collectibles.product(skuId);
        if (!product || seen.has(product.sku_id)) continue;
        seen.add(product.sku_id);
        products.push(storefrontProduct(product, product.category_sku_id ? categories.get(product.category_sku_id) : undefined));
    }
    return products;
};

const COLLECTION_ASSETS = [
    "hero_banner_url",
    "hero_banner_animated_url",
    "hero_logo_url",
    "catalog_banner_url",
    "featured_block_url",
    "logo_url",
    "pdp_bg_url",
    "mobile_banner_url",
    "mobile_bg_url",
    "mobile_hero_url",
    "hero_block_title",
    "banner_text_color",
] as const;

export const storefrontCollection = (category: CollectibleCategory) => {
    const created = createdAt(category.sku_id);
    return {
        id: category.sku_id,
        name: category.name,
        description: category.summary ?? "",
        application_id: COLLECTIBLES_APPLICATION_ID,
        created_at: created,
        updated_at: created,
        unpublished_at: null,
        unpublish_settings: null,
        is_orbs_exclusive: false,
        products: category.products.map((product) => storefrontProduct(product, category)),
        tenant_metadata: {
            collectibles: {
                styles: category.styles ?? null,
                hero_ranking: category.hero_ranking ?? category.products.map((product) => product.sku_id),
                ...Object.fromEntries(COLLECTION_ASSETS.map((key) => [key, category[key] ?? null])),
            },
        },
    };
};

export const storefrontCollections = async (ids: string[]) => {
    const categories = new Map((await Collectibles.builtinCategories()).map((category) => [category.sku_id, category]));
    for (const category of await Collectibles.categories()) categories.set(category.sku_id, category);
    return [...new Set(ids)].flatMap((id) => {
        const category = categories.get(id);
        return category ? [storefrontCollection(category)] : [];
    });
};

export const storefrontListedCollections = async () => (await Collectibles.categories()).filter((category) => category.products.length).map(storefrontCollection);

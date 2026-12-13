import { WishlistItem, WishlistSettings } from "@spacebar/database";
import { Collectibles, DiscordApiErrors } from "@spacebar/util";

export const WISHLIST_PRODUCT_LINE_COLLECTIBLES = 7;
export const WISHLIST_PRIVATE = 0;
export const WISHLIST_PUBLIC = 1;

type Product = NonNullable<Awaited<ReturnType<typeof Collectibles.product>>>;

const skuFor = (product: Product) => {
    const item = product.items?.[0];
    return {
        id: product.sku_id,
        type: 2,
        product_line: WISHLIST_PRODUCT_LINE_COLLECTIBLES,
        name: product.name,
        summary: product.summary ?? "",
        description: product.summary ?? "",
        slug: "",
        flags: 0,
        premium: false,
        deleted: false,
        restricted: false,
        show_age_gate: false,
        exclusive: false,
        available_regions: [],
        locales: ["en-US"],
        prices: product.prices ?? {},
        tenant_metadata: {
            collectibles: {
                type: product.type,
                item,
                category_sku_id: product.category_sku_id,
                premium_type: product.premium_type,
                is_first_party: product.is_first_party ?? true,
            },
        },
    };
};

const itemFor = (product: Product, row: WishlistItem) => {
    const bundle = (product.bundled_products ?? []).length > 0;
    return {
        sku_id: product.sku_id,
        sku_product_line: WISHLIST_PRODUCT_LINE_COLLECTIBLES,
        sku_name: product.name,
        is_owned: false,
        gifter_user_id: null,
        added_at: row.added_at.toISOString(),
        sku: skuFor(product),
        ...(bundle ? { bundle_items: (product.bundled_products ?? []).flatMap((bundled) => bundled.items ?? []) } : { collectibles_item: product.items?.[0] }),
    };
};

export const wishlistVisibility = async (userId: string) => (await WishlistSettings.findOne({ where: { user_id: userId } }))?.visibility ?? WISHLIST_PUBLIC;

export const wishlistExists = async (userId: string) =>
    (await WishlistItem.count({ where: { user_id: userId } })) > 0 || (await WishlistSettings.count({ where: { user_id: userId } })) > 0;

export const wishlistSettingsFor = async (userId: string) => {
    if (!(await wishlistExists(userId))) return undefined;
    return { [userId]: { visibility: await wishlistVisibility(userId) } };
};

export const wishlistResponse = async (userId: string) => {
    const rows = await WishlistItem.find({ where: { user_id: userId }, order: { position: "ASC", added_at: "ASC" } });
    const items = [];
    for (const row of rows) {
        const product = await Collectibles.product(row.sku_id);
        if (product) items.push(itemFor(product, row));
    }
    return { id: userId, user_id: userId, wishlist_items: items, storefront_pricing: null };
};

export const assertWishlistReadable = async (viewerId: string, ownerId: string) => {
    if (viewerId === ownerId) return;
    if ((await wishlistVisibility(ownerId)) !== WISHLIST_PUBLIC) throw DiscordApiErrors.MISSING_ACCESS;
};

export const assertOwnWishlist = (userId: string, wishlistId: string) => {
    if (wishlistId !== userId) throw DiscordApiErrors.MISSING_ACCESS;
};

export const renumberWishlist = async (userId: string, orderedSkuIds: string[]) => {
    for (const [position, sku_id] of orderedSkuIds.entries()) await WishlistItem.update({ user_id: userId, sku_id }, { position });
};

# Shop

The Shop runs on Discord's own client, so the server answers the same endpoints Discord's does.

## Home

`GET /collectibles-shop` builds the Featured tab. The hero is the first listed category that has banner art, the featured row holds up to three other categories with card art, and the feed lists every listed product. Categories without art still appear in Browse and search. The Steam category ships with its own banner, card and wordmark under `assets/public/steam-frames/`.

## Products and collections

This client loads every product card through the storefront API, so these endpoints turn catalogue entries into storefront records:

| Endpoint                                      | Returns                                                                               |
| --------------------------------------------- | ------------------------------------------------------------------------------------- |
| `GET /storefront/products/skus?sku_ids=`      | Up to 200 products, one per SKU. Unknown SKUs are left out, so the client hides them. |
| `GET /storefront/products/sku/<sku_id>`       | One product, or 404.                                                                  |
| `GET /storefront/collections?collection_ids=` | Up to 50 categories with their products and art.                                      |
| `GET /storefront/collections/<id>`            | One category, or 404.                                                                 |

A product carries one SKU, or one per variant for a variants group. Each SKU has the collectibles product line, its catalogue prices, which are all free, and the item the card and preview draw. A bundle's SKU lists the bundled SKUs. Hidden categories still resolve, so items people already own keep their pages.

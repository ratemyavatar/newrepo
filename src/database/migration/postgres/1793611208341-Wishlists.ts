import type { MigrationInterface, QueryRunner } from "typeorm";

export class Wishlists1793611208341 implements MigrationInterface {
    name = "Wishlists1793611208341";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "wishlist_items" ("id" bigint PRIMARY KEY NOT NULL, "user_id" bigint NOT NULL, "sku_id" character varying NOT NULL, "position" integer NOT NULL DEFAULT 0, "added_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_wishlist_item_user_sku" UNIQUE ("user_id", "sku_id"), CONSTRAINT "FK_wishlist_item_user_id" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE)`,
        );
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_wishlist_items_user_position" ON "wishlist_items" ("user_id", "position")`);
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "wishlist_settings" ("id" bigint PRIMARY KEY NOT NULL, "user_id" bigint NOT NULL, "visibility" integer NOT NULL DEFAULT 1, CONSTRAINT "UQ_wishlist_settings_user_id" UNIQUE ("user_id"), CONSTRAINT "FK_wishlist_settings_user_id" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE)`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "wishlist_settings"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "wishlist_items"`);
    }
}

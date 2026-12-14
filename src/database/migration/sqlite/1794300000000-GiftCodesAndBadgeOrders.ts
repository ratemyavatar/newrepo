import type { MigrationInterface, QueryRunner } from "typeorm";

export class GiftCodesAndBadgeOrders1794300000000 implements MigrationInterface {
    name = "GiftCodesAndBadgeOrders1794300000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "gift_codes" ("code" varchar PRIMARY KEY NOT NULL, "entitlement_id" int8 NOT NULL, "sku_id" int8 NOT NULL, "subscription_plan_id" int8, "user_id" int8 NOT NULL, "gift_style" integer, "created_at" datetime NOT NULL, "redeemed_by" int8, "redeemed_at" datetime, "revoked" boolean NOT NULL DEFAULT (0), CONSTRAINT "FK_gift_codes_user_id" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
        );
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_gift_codes_user_id" ON "gift_codes" ("user_id")`);
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "badge_orders" ("id" int8 PRIMARY KEY NOT NULL, "user_id" int8 NOT NULL, "description" varchar NOT NULL, "icon" varchar NOT NULL, "amount_sol" varchar NOT NULL, "address" varchar NOT NULL, "tx_signature" varchar, "status" varchar NOT NULL, "created_at" datetime NOT NULL, "reviewed_at" datetime, "reviewed_by" int8, "badge_id" int8, CONSTRAINT "FK_badge_orders_user_id" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
        );
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_badge_orders_user_id" ON "badge_orders" ("user_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_badge_orders_status" ON "badge_orders" ("status")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "badge_orders"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "gift_codes"`);
    }
}

import type { MigrationInterface, QueryRunner } from "typeorm";

export class GiftCodesAndBadgeOrders1794300000000 implements MigrationInterface {
    name = "GiftCodesAndBadgeOrders1794300000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "gift_codes" ("code" character varying NOT NULL, "entitlement_id" bigint NOT NULL, "sku_id" bigint NOT NULL, "subscription_plan_id" bigint, "user_id" bigint NOT NULL, "gift_style" integer, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "redeemed_by" bigint, "redeemed_at" TIMESTAMP WITH TIME ZONE, "revoked" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_gift_codes" PRIMARY KEY ("code"), CONSTRAINT "FK_gift_codes_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
        );
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_gift_codes_user_id" ON "gift_codes" ("user_id")`);
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "badge_orders" ("id" bigint NOT NULL, "user_id" bigint NOT NULL, "description" character varying NOT NULL, "icon" character varying NOT NULL, "amount_sol" character varying NOT NULL, "address" character varying NOT NULL, "tx_signature" character varying, "status" character varying NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "reviewed_at" TIMESTAMP WITH TIME ZONE, "reviewed_by" bigint, "badge_id" bigint, CONSTRAINT "PK_badge_orders" PRIMARY KEY ("id"), CONSTRAINT "FK_badge_orders_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
        );
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_badge_orders_user_id" ON "badge_orders" ("user_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_badge_orders_status" ON "badge_orders" ("status")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "badge_orders"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "gift_codes"`);
    }
}

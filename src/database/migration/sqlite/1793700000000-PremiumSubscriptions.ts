import type { MigrationInterface, QueryRunner } from "typeorm";

export class PremiumSubscriptions1793700000000 implements MigrationInterface {
    name = "PremiumSubscriptions1793700000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "premium_subscriptions" ("id" int8 PRIMARY KEY NOT NULL, "user_id" int8 NOT NULL, "plan_id" varchar NOT NULL, "status" integer NOT NULL DEFAULT 1, "created_at" datetime NOT NULL, "current_period_start" datetime NOT NULL, "current_period_end" datetime NOT NULL, "canceled_at" datetime, CONSTRAINT "FK_premium_subscription_user_id" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
        );
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_premium_subscriptions_user" ON "premium_subscriptions" ("user_id")`);
        await queryRunner.query(`UPDATE "users" SET "premium" = 0, "premium_type" = 0, "premium_since" = NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "premium_subscriptions"`);
    }
}

import type { MigrationInterface, QueryRunner } from "typeorm";

export class PremiumSubscriptions1793700000000 implements MigrationInterface {
    name = "PremiumSubscriptions1793700000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "premium_subscriptions" ("id" bigint PRIMARY KEY NOT NULL, "user_id" bigint NOT NULL, "plan_id" character varying NOT NULL, "status" integer NOT NULL DEFAULT 1, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "current_period_start" TIMESTAMP WITH TIME ZONE NOT NULL, "current_period_end" TIMESTAMP WITH TIME ZONE NOT NULL, "canceled_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "FK_premium_subscription_user_id" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE)`,
        );
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_premium_subscriptions_user" ON "premium_subscriptions" ("user_id")`);
        await queryRunner.query(`UPDATE "users" SET "premium" = false, "premium_type" = 0, "premium_since" = NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "premium_subscriptions"`);
    }
}

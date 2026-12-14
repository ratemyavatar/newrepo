import type { MigrationInterface, QueryRunner } from "typeorm";

export class GuildBoosts1793800000000 implements MigrationInterface {
    name = "GuildBoosts1793800000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "premium_guild_slots" ("id" bigint PRIMARY KEY NOT NULL, "user_id" bigint NOT NULL, "subscription_id" character varying NOT NULL, "guild_id" character varying, "boost_id" character varying, "boosted_at" TIMESTAMP WITH TIME ZONE, "cooldown_ends_at" TIMESTAMP WITH TIME ZONE, "canceled" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "FK_premium_guild_slot_user_id" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE)`,
        );
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_premium_guild_slots_user" ON "premium_guild_slots" ("user_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_premium_guild_slots_guild" ON "premium_guild_slots" ("guild_id")`);
        await queryRunner.query(`ALTER TABLE "premium_subscriptions" ADD COLUMN IF NOT EXISTS "boost_quantity" integer NOT NULL DEFAULT 0`);
        await queryRunner.query(`UPDATE "guilds" SET "premium_subscription_count" = 0, "premium_tier" = 0`);
        await queryRunner.query(`UPDATE "members" SET "premium_since" = NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "premium_subscriptions" DROP COLUMN IF EXISTS "boost_quantity"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "premium_guild_slots"`);
    }
}

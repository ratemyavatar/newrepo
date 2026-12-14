import type { MigrationInterface, QueryRunner } from "typeorm";

export class GuildBoosts1793800000000 implements MigrationInterface {
    name = "GuildBoosts1793800000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "premium_guild_slots" ("id" int8 PRIMARY KEY NOT NULL, "user_id" int8 NOT NULL, "subscription_id" varchar NOT NULL, "guild_id" varchar, "boost_id" varchar, "boosted_at" datetime, "cooldown_ends_at" datetime, "canceled" boolean NOT NULL DEFAULT (0), "created_at" datetime NOT NULL, CONSTRAINT "FK_premium_guild_slot_user_id" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
        );
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_premium_guild_slots_user" ON "premium_guild_slots" ("user_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_premium_guild_slots_guild" ON "premium_guild_slots" ("guild_id")`);
        const columns: { name: string }[] = await queryRunner.query(`PRAGMA table_info("premium_subscriptions")`);
        if (!columns.some((column) => column.name === "boost_quantity"))
            await queryRunner.query(`ALTER TABLE "premium_subscriptions" ADD COLUMN "boost_quantity" integer NOT NULL DEFAULT (0)`);
        await queryRunner.query(`UPDATE "guilds" SET "premium_subscription_count" = 0, "premium_tier" = 0`);
        await queryRunner.query(`UPDATE "members" SET "premium_since" = NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "premium_guild_slots"`);
    }
}

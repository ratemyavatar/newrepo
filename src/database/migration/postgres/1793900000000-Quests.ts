import type { MigrationInterface, QueryRunner } from "typeorm";

export class Quests1793900000000 implements MigrationInterface {
    name = "Quests1793900000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "quests" ("id" bigint PRIMARY KEY NOT NULL, "config" text NOT NULL, "published" boolean NOT NULL DEFAULT false, "deleted" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL)`,
        );
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "quest_user_statuses" ("id" bigint PRIMARY KEY NOT NULL, "user_id" bigint NOT NULL, "quest_id" bigint NOT NULL, "enrolled_at" TIMESTAMP WITH TIME ZONE, "completed_at" TIMESTAMP WITH TIME ZONE, "claimed_at" TIMESTAMP WITH TIME ZONE, "orb_quantity_claimed" integer, "dismissed_quest_content" integer NOT NULL DEFAULT 0, "progress" text NOT NULL, CONSTRAINT "FK_quest_user_status_user_id" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE, CONSTRAINT "FK_quest_user_status_quest_id" FOREIGN KEY ("quest_id") REFERENCES "quests" ("id") ON DELETE CASCADE)`,
        );
        await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_quest_user_statuses_user_quest" ON "quest_user_statuses" ("user_id", "quest_id")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "quest_user_statuses"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "quests"`);
    }
}

import type { MigrationInterface, QueryRunner } from "typeorm";

export class Quests1793900000000 implements MigrationInterface {
    name = "Quests1793900000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "quests" ("id" int8 PRIMARY KEY NOT NULL, "config" text NOT NULL, "published" boolean NOT NULL DEFAULT (0), "deleted" boolean NOT NULL DEFAULT (0), "created_at" datetime NOT NULL, "updated_at" datetime NOT NULL)`,
        );
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "quest_user_statuses" ("id" int8 PRIMARY KEY NOT NULL, "user_id" int8 NOT NULL, "quest_id" int8 NOT NULL, "enrolled_at" datetime, "completed_at" datetime, "claimed_at" datetime, "orb_quantity_claimed" integer, "dismissed_quest_content" integer NOT NULL DEFAULT (0), "progress" text NOT NULL, CONSTRAINT "FK_quest_user_status_user_id" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION, CONSTRAINT "FK_quest_user_status_quest_id" FOREIGN KEY ("quest_id") REFERENCES "quests" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
        );
        await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_quest_user_statuses_user_quest" ON "quest_user_statuses" ("user_id", "quest_id")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "quest_user_statuses"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "quests"`);
    }
}

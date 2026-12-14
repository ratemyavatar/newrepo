import type { MigrationInterface, QueryRunner } from "typeorm";

export class BadgeStats1794000000000 implements MigrationInterface {
    name = "BadgeStats1794000000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "user_badge_stats" ("user_id" int8 PRIMARY KEY NOT NULL, "game_seconds" integer NOT NULL DEFAULT (0), "games" text NOT NULL, "playing" varchar, "playing_since" datetime, "stream_seconds" integer NOT NULL DEFAULT (0), "streaming_since" datetime, "stream_watched" boolean NOT NULL DEFAULT (0), CONSTRAINT "FK_user_badge_stats_user_id" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "user_badge_stats"`);
    }
}

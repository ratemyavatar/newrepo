import type { MigrationInterface, QueryRunner } from "typeorm";

export class BadgeStats1794000000000 implements MigrationInterface {
    name = "BadgeStats1794000000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "user_badge_stats" ("user_id" bigint PRIMARY KEY NOT NULL, "game_seconds" integer NOT NULL DEFAULT 0, "games" text NOT NULL, "playing" character varying, "playing_since" TIMESTAMP WITH TIME ZONE, "stream_seconds" integer NOT NULL DEFAULT 0, "streaming_since" TIMESTAMP WITH TIME ZONE, "stream_watched" boolean NOT NULL DEFAULT false, CONSTRAINT "FK_user_badge_stats_user_id" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE)`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "user_badge_stats"`);
    }
}

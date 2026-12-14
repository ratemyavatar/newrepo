import type { MigrationInterface, QueryRunner } from "typeorm";

export class NormalizeRolePositions1794200000000 implements MigrationInterface {
    name = "NormalizeRolePositions1794200000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `UPDATE "roles" SET "position" = ranked."rank" FROM (SELECT "id", ROW_NUMBER() OVER (PARTITION BY "guild_id" ORDER BY "position" ASC, "id" DESC) AS "rank" FROM "roles" WHERE "id" <> "guild_id") AS ranked WHERE "roles"."id" = ranked."id" AND "roles"."position" <> ranked."rank"`,
        );
        await queryRunner.query(`UPDATE "roles" SET "position" = 0 WHERE "id" = "guild_id" AND "position" <> 0`);
    }

    public async down(): Promise<void> {}
}

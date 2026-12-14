import type { MigrationInterface, QueryRunner } from "typeorm";

const TABLES = [
    "federation_inbox_events",
    "federation_outbox",
    "federation_deliveries",
    "federation_moves",
    "federation_instance_keys",
    "federated_e2ee_keys",
    "federated_objects",
    "federation_verified_guilds",
    "federation_blocks",
    "federation_peers",
    "federation_state",
    "e2ee_recovery",
    "e2ee_key_backups",
    "e2ee_backup_keys",
    "e2ee_devices",
    "e2ee_identities",
];

const COLUMNS: [string, string][] = [
    ["users", "federated_instance"],
    ["users", "remote_badges"],
    ["channels", "federated_instance"],
    ["channels", "e2ee_enabled_at"],
    ["guilds", "federated_instance"],
    ["guilds", "global_discovery"],
    ["guilds", "global_discovery_hidden"],
    ["guilds", "global_discovery_verified"],
    ["messages", "authorship"],
    ["messages", "encrypted"],
];

const INDEXES = ["IDX_users_federated_instance", "IDX_guilds_federated_instance", "IDX_channels_federated_instance", "IDX_guilds_global_discovery"];

const hasColumn = async (queryRunner: QueryRunner, table: string, column: string) =>
    ((await queryRunner.query(`SELECT name FROM pragma_table_info('${table}') WHERE name = '${column}'`)) as unknown[]).length > 0;

export class RemoveFederationAndE2ee1794100000000 implements MigrationInterface {
    name = "RemoveFederationAndE2ee1794100000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        if (await hasColumn(queryRunner, "messages", "encrypted")) await queryRunner.query(`DELETE FROM "messages" WHERE "encrypted" IS NOT NULL`);
        if (await hasColumn(queryRunner, "channels", "federated_instance")) {
            await queryRunner.query(`UPDATE "channels" SET "parent_id" = NULL WHERE "parent_id" IN (SELECT "id" FROM "channels" WHERE "federated_instance" IS NOT NULL)`);
            await queryRunner.query(`DELETE FROM "messages" WHERE "channel_id" IN (SELECT "id" FROM "channels" WHERE "federated_instance" IS NOT NULL)`);
            await queryRunner.query(`DELETE FROM "channels" WHERE "federated_instance" IS NOT NULL`);
        }
        if (await hasColumn(queryRunner, "guilds", "federated_instance")) {
            await queryRunner.query(`UPDATE "channels" SET "parent_id" = NULL WHERE "guild_id" IN (SELECT "id" FROM "guilds" WHERE "federated_instance" IS NOT NULL)`);
            await queryRunner.query(`DELETE FROM "messages" WHERE "guild_id" IN (SELECT "id" FROM "guilds" WHERE "federated_instance" IS NOT NULL)`);
            await queryRunner.query(`DELETE FROM "channels" WHERE "guild_id" IN (SELECT "id" FROM "guilds" WHERE "federated_instance" IS NOT NULL)`);
            await queryRunner.query(
                `UPDATE "templates" SET "source_guild_id" = NULL WHERE "source_guild_id" IN (SELECT "id" FROM "guilds" WHERE "federated_instance" IS NOT NULL)`,
            );
            await queryRunner.query(`DELETE FROM "guilds" WHERE "federated_instance" IS NOT NULL`);
        }
        if (await hasColumn(queryRunner, "users", "federated_instance"))
            await queryRunner.query(`UPDATE "users" SET "disabled" = 1, "deleted" = 1 WHERE "federated_instance" IS NOT NULL`);
        await queryRunner.query(`DROP TRIGGER IF EXISTS "TRG_recipients_record_former"`);
        await queryRunner.query(
            `CREATE TRIGGER "TRG_recipients_record_former" AFTER DELETE ON "recipients" WHEN EXISTS (SELECT 1 FROM "channels" WHERE "id" = OLD."channel_id" AND "type" IN (1, 3)) BEGIN INSERT INTO "former_recipients" ("channel_id", "user_id", "host_instance", "left_at") VALUES (OLD."channel_id", OLD."user_id", NULL, datetime('now')) ON CONFLICT ("channel_id", "user_id") DO UPDATE SET "host_instance" = NULL, "left_at" = excluded."left_at"; END`,
        );
        for (const index of INDEXES) await queryRunner.query(`DROP INDEX IF EXISTS "${index}"`);
        for (const [table, column] of COLUMNS) if (await hasColumn(queryRunner, table, column)) await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN "${column}"`);
        for (const table of TABLES) await queryRunner.query(`DROP TABLE IF EXISTS "${table}"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        if (!(await hasColumn(queryRunner, "users", "federated_instance"))) await queryRunner.query(`ALTER TABLE "users" ADD COLUMN "federated_instance" varchar`);
        if (!(await hasColumn(queryRunner, "users", "remote_badges"))) await queryRunner.query(`ALTER TABLE "users" ADD COLUMN "remote_badges" text`);
        if (!(await hasColumn(queryRunner, "channels", "federated_instance"))) await queryRunner.query(`ALTER TABLE "channels" ADD COLUMN "federated_instance" varchar`);
        if (!(await hasColumn(queryRunner, "channels", "e2ee_enabled_at"))) await queryRunner.query(`ALTER TABLE "channels" ADD COLUMN "e2ee_enabled_at" datetime`);
        if (!(await hasColumn(queryRunner, "guilds", "federated_instance"))) await queryRunner.query(`ALTER TABLE "guilds" ADD COLUMN "federated_instance" varchar`);
        if (!(await hasColumn(queryRunner, "guilds", "global_discovery")))
            await queryRunner.query(`ALTER TABLE "guilds" ADD COLUMN "global_discovery" boolean NOT NULL DEFAULT (0)`);
        if (!(await hasColumn(queryRunner, "guilds", "global_discovery_hidden")))
            await queryRunner.query(`ALTER TABLE "guilds" ADD COLUMN "global_discovery_hidden" boolean NOT NULL DEFAULT (0)`);
        if (!(await hasColumn(queryRunner, "guilds", "global_discovery_verified")))
            await queryRunner.query(`ALTER TABLE "guilds" ADD COLUMN "global_discovery_verified" boolean NOT NULL DEFAULT (0)`);
        if (!(await hasColumn(queryRunner, "messages", "authorship"))) await queryRunner.query(`ALTER TABLE "messages" ADD COLUMN "authorship" text`);
        if (!(await hasColumn(queryRunner, "messages", "encrypted"))) await queryRunner.query(`ALTER TABLE "messages" ADD COLUMN "encrypted" text`);
    }
}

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
    (
        (await queryRunner.query(`SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 AND column_name = $2`, [
            table,
            column,
        ])) as unknown[]
    ).length > 0;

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
            await queryRunner.query(`UPDATE "users" SET "disabled" = true, "deleted" = true WHERE "federated_instance" IS NOT NULL`);
        await queryRunner.query(
            `CREATE OR REPLACE FUNCTION "record_former_recipient"() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                INSERT INTO "former_recipients" ("channel_id", "user_id", "host_instance", "left_at")
                SELECT OLD."channel_id", OLD."user_id", NULL, now() FROM "channels" c WHERE c."id" = OLD."channel_id" AND c."type" IN (1, 3)
                ON CONFLICT ("channel_id", "user_id") DO UPDATE SET "host_instance" = NULL, "left_at" = EXCLUDED."left_at";
                RETURN OLD;
            END $$`,
        );
        for (const index of INDEXES) await queryRunner.query(`DROP INDEX IF EXISTS "${index}"`);
        for (const [table, column] of COLUMNS) if (await hasColumn(queryRunner, table, column)) await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN "${column}"`);
        for (const table of TABLES) await queryRunner.query(`DROP TABLE IF EXISTS "${table}" CASCADE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "federated_instance" varchar`);
        await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "remote_badges" jsonb`);
        await queryRunner.query(`ALTER TABLE "channels" ADD COLUMN IF NOT EXISTS "federated_instance" varchar`);
        await queryRunner.query(`ALTER TABLE "channels" ADD COLUMN IF NOT EXISTS "e2ee_enabled_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "guilds" ADD COLUMN IF NOT EXISTS "federated_instance" varchar`);
        await queryRunner.query(`ALTER TABLE "guilds" ADD COLUMN IF NOT EXISTS "global_discovery" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "guilds" ADD COLUMN IF NOT EXISTS "global_discovery_hidden" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "guilds" ADD COLUMN IF NOT EXISTS "global_discovery_verified" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "authorship" text`);
        await queryRunner.query(`ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "encrypted" jsonb`);
    }
}

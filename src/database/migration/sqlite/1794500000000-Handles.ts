import type { MigrationInterface, QueryRunner } from "typeorm";

export class Handles1794500000000 implements MigrationInterface {
    name = "Handles1794500000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD COLUMN "base_username" varchar`);
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "crypto_wallets" ("id" bigint PRIMARY KEY NOT NULL, "user_id" bigint NOT NULL, "currency" varchar NOT NULL, "address" varchar NOT NULL, "created_at" datetime NOT NULL, CONSTRAINT "FK_crypto_wallets_user_id" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
        );
        await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_crypto_wallets_user_currency" ON "crypto_wallets" ("user_id", "currency")`);
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "handles" ("name" varchar PRIMARY KEY NOT NULL, "owner_id" bigint NOT NULL, "source" varchar NOT NULL, "acquired_at" datetime NOT NULL, "price" varchar, "price_currency" varchar, "listed_at" datetime, CONSTRAINT "FK_handles_owner_id" FOREIGN KEY ("owner_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
        );
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_handles_owner_id" ON "handles" ("owner_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_handles_listed_at" ON "handles" ("listed_at")`);
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "handle_trades" ("id" bigint PRIMARY KEY NOT NULL, "kind" varchar NOT NULL, "handle" varchar NOT NULL, "seller_id" bigint NOT NULL, "buyer_id" bigint NOT NULL, "offered_handle" varchar, "currency" varchar, "amount" varchar, "address" varchar, "tx_hash" varchar, "status" varchar NOT NULL, "created_at" datetime NOT NULL, "resolved_at" datetime)`,
        );
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_handle_trades_handle" ON "handle_trades" ("handle")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_handle_trades_seller_id" ON "handle_trades" ("seller_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_handle_trades_buyer_id" ON "handle_trades" ("buyer_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_handle_trades_status" ON "handle_trades" ("status")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "handle_trades"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "handles"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "crypto_wallets"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "base_username"`);
    }
}

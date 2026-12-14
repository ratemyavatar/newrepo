import type { MigrationInterface, QueryRunner } from "typeorm";

export class Handles1794500000000 implements MigrationInterface {
    name = "Handles1794500000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD COLUMN "base_username" character varying`);
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "crypto_wallets" ("id" bigint PRIMARY KEY NOT NULL, "user_id" bigint NOT NULL, "currency" character varying NOT NULL, "address" character varying NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "FK_crypto_wallets_user_id" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
        );
        await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_crypto_wallets_user_currency" ON "crypto_wallets" ("user_id", "currency")`);
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "handles" ("name" character varying PRIMARY KEY NOT NULL, "owner_id" bigint NOT NULL, "source" character varying NOT NULL, "acquired_at" TIMESTAMP WITH TIME ZONE NOT NULL, "price" character varying, "price_currency" character varying, "listed_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "FK_handles_owner_id" FOREIGN KEY ("owner_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
        );
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_handles_owner_id" ON "handles" ("owner_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_handles_listed_at" ON "handles" ("listed_at")`);
        await queryRunner.query(
            `CREATE TABLE IF NOT EXISTS "handle_trades" ("id" bigint PRIMARY KEY NOT NULL, "kind" character varying NOT NULL, "handle" character varying NOT NULL, "seller_id" bigint NOT NULL, "buyer_id" bigint NOT NULL, "offered_handle" character varying, "currency" character varying, "amount" character varying, "address" character varying, "tx_hash" character varying, "status" character varying NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "resolved_at" TIMESTAMP WITH TIME ZONE)`,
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

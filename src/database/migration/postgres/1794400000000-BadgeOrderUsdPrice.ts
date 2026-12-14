import type { MigrationInterface, QueryRunner } from "typeorm";

export class BadgeOrderUsdPrice1794400000000 implements MigrationInterface {
    name = "BadgeOrderUsdPrice1794400000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "badge_orders" ADD COLUMN "amount_usd" character varying`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "badge_orders" DROP COLUMN "amount_usd"`);
    }
}

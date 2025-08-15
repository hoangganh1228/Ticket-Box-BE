import { MigrationInterface, QueryRunner } from "typeorm";

export class AddIsSpecialAndTrendingToEvents1755231450207 implements MigrationInterface {
    name = 'AddIsSpecialAndTrendingToEvents1755231450207'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`events\` ADD \`is_special\` tinyint NOT NULL DEFAULT 0`);
        await queryRunner.query(`ALTER TABLE \`events\` ADD \`is_trending\` tinyint NOT NULL DEFAULT 0`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`events\` DROP COLUMN \`is_trending\``);
        await queryRunner.query(`ALTER TABLE \`events\` DROP COLUMN \`is_special\``);
    }

}

import { MigrationInterface, QueryRunner } from "typeorm";

export class AddVideoUrlToEvents1755505719403 implements MigrationInterface {
    name = 'AddVideoUrlToEvents1755505719403'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`events\` ADD \`videoUrl\` varchar(250) NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`events\` DROP COLUMN \`videoUrl\``);
    }

}

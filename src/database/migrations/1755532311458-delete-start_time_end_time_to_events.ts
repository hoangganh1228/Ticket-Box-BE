import { MigrationInterface, QueryRunner } from "typeorm";

export class DeleteStartTimeEndTimeToEvents1755532311458 implements MigrationInterface {
    name = 'DeleteStartTimeEndTimeToEvents1755532311458'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`events\` DROP COLUMN \`start_time\``);
        await queryRunner.query(`ALTER TABLE \`events\` DROP COLUMN \`end_time\``);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`events\` ADD \`end_time\` datetime NULL`);
        await queryRunner.query(`ALTER TABLE \`events\` ADD \`start_time\` datetime NULL`);
    }

}

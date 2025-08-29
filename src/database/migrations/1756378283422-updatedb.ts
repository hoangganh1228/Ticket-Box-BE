import { MigrationInterface, QueryRunner } from "typeorm";

export class Updatedb1756378283422 implements MigrationInterface {
    name = 'Updatedb1756378283422'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE \`user_role_permissions\` (\`id\` int NOT NULL, \`permission_id\` int NOT NULL, \`role_id\` int NOT NULL, \`created_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, \`updated_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`permissions\` (\`id\` int NOT NULL AUTO_INCREMENT, \`route_code\` varchar(255) NULL, \`path\` varchar(255) NULL, \`method\` varchar(255) NULL, \`display_name\` varchar(255) NULL, \`created_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, \`updated_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE INDEX \`IDX_a22f91f82ebcd348b232bcc607\` (\`route_code\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`event_role_permissions\` (\`id\` int NOT NULL AUTO_INCREMENT, \`event_role_id\` int NOT NULL, \`permission_id\` int NOT NULL, PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`event_roles\` (\`id\` int NOT NULL AUTO_INCREMENT, \`code\` varchar(50) NOT NULL, \`display_name\` varchar(255) NULL, \`created_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, \`updated_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE INDEX \`IDX_3917871d332634bb3b0e62ff99\` (\`code\`), UNIQUE INDEX \`IDX_9e0cdc4e699fcc0612b1a12166\` (\`display_name\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`event_memberships\` (\`id\` int NOT NULL AUTO_INCREMENT, \`user_id\` int NOT NULL, \`event_id\` int NOT NULL, \`event_role_id\` int NOT NULL, \`joined_at\` datetime NULL, PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`ALTER TABLE \`tickets\` ADD \`start_time\` datetime NULL`);
        await queryRunner.query(`ALTER TABLE \`tickets\` ADD \`end_time\` datetime NULL`);
        await queryRunner.query(`ALTER TABLE \`settings\` ADD \`url\` varchar(255) NULL`);
        await queryRunner.query(`ALTER TABLE \`users\` ADD \`role_id\` int NULL`);
        await queryRunner.query(`ALTER TABLE \`shows\` DROP COLUMN \`created_at\``);
        await queryRunner.query(`ALTER TABLE \`shows\` ADD \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)`);
        await queryRunner.query(`ALTER TABLE \`shows\` DROP COLUMN \`updated_at\``);
        await queryRunner.query(`ALTER TABLE \`shows\` ADD \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)`);
        await queryRunner.query(`ALTER TABLE \`settings\` CHANGE \`type\` \`type\` enum ('public', 'private_link') NOT NULL DEFAULT 'public'`);
        await queryRunner.query(`ALTER TABLE \`events\` CHANGE \`status\` \`status\` enum ('draft', 'pending', 'approved', 'rejected') NOT NULL DEFAULT 'draft'`);
        await queryRunner.query(`ALTER TABLE \`tickets\` ADD CONSTRAINT \`FK_81fa3650935b12f80f7968fd0cf\` FOREIGN KEY (\`show_id\`) REFERENCES \`shows\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`user_role_permissions\` ADD CONSTRAINT \`FK_3eb2fe2bf4c1d096d224bfe8e4d\` FOREIGN KEY (\`role_id\`) REFERENCES \`roles\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`user_role_permissions\` ADD CONSTRAINT \`FK_8b96e1d08d00d10f645b8d2f952\` FOREIGN KEY (\`permission_id\`) REFERENCES \`permissions\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`event_role_permissions\` ADD CONSTRAINT \`FK_e8d4deb508773852aee561337c9\` FOREIGN KEY (\`event_role_id\`) REFERENCES \`event_roles\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`event_memberships\` ADD CONSTRAINT \`FK_02ef511b12992ff3a969b3905d0\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`event_memberships\` ADD CONSTRAINT \`FK_dd855a362bfd8662c1fb4aa5380\` FOREIGN KEY (\`event_id\`) REFERENCES \`events\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`event_memberships\` ADD CONSTRAINT \`FK_318aabc5dbc74da9c8600f7737e\` FOREIGN KEY (\`event_role_id\`) REFERENCES \`event_roles\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`event_memberships\` DROP FOREIGN KEY \`FK_318aabc5dbc74da9c8600f7737e\``);
        await queryRunner.query(`ALTER TABLE \`event_memberships\` DROP FOREIGN KEY \`FK_dd855a362bfd8662c1fb4aa5380\``);
        await queryRunner.query(`ALTER TABLE \`event_memberships\` DROP FOREIGN KEY \`FK_02ef511b12992ff3a969b3905d0\``);
        await queryRunner.query(`ALTER TABLE \`event_role_permissions\` DROP FOREIGN KEY \`FK_e8d4deb508773852aee561337c9\``);
        await queryRunner.query(`ALTER TABLE \`user_role_permissions\` DROP FOREIGN KEY \`FK_8b96e1d08d00d10f645b8d2f952\``);
        await queryRunner.query(`ALTER TABLE \`user_role_permissions\` DROP FOREIGN KEY \`FK_3eb2fe2bf4c1d096d224bfe8e4d\``);
        await queryRunner.query(`ALTER TABLE \`tickets\` DROP FOREIGN KEY \`FK_81fa3650935b12f80f7968fd0cf\``);
        await queryRunner.query(`ALTER TABLE \`events\` CHANGE \`status\` \`status\` enum ('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending'`);
        await queryRunner.query(`ALTER TABLE \`settings\` CHANGE \`type\` \`type\` enum ('public', 'private_link', 'group_only') NOT NULL DEFAULT 'public'`);
        await queryRunner.query(`ALTER TABLE \`shows\` DROP COLUMN \`updated_at\``);
        await queryRunner.query(`ALTER TABLE \`shows\` ADD \`updated_at\` timestamp(0) NOT NULL DEFAULT CURRENT_TIMESTAMP`);
        await queryRunner.query(`ALTER TABLE \`shows\` DROP COLUMN \`created_at\``);
        await queryRunner.query(`ALTER TABLE \`shows\` ADD \`created_at\` timestamp(0) NOT NULL DEFAULT CURRENT_TIMESTAMP`);
        await queryRunner.query(`ALTER TABLE \`users\` DROP COLUMN \`role_id\``);
        await queryRunner.query(`ALTER TABLE \`settings\` DROP COLUMN \`url\``);
        await queryRunner.query(`ALTER TABLE \`tickets\` DROP COLUMN \`end_time\``);
        await queryRunner.query(`ALTER TABLE \`tickets\` DROP COLUMN \`start_time\``);
        await queryRunner.query(`DROP TABLE \`event_memberships\``);
        await queryRunner.query(`DROP INDEX \`IDX_9e0cdc4e699fcc0612b1a12166\` ON \`event_roles\``);
        await queryRunner.query(`DROP INDEX \`IDX_3917871d332634bb3b0e62ff99\` ON \`event_roles\``);
        await queryRunner.query(`DROP TABLE \`event_roles\``);
        await queryRunner.query(`DROP TABLE \`event_role_permissions\``);
        await queryRunner.query(`DROP INDEX \`IDX_a22f91f82ebcd348b232bcc607\` ON \`permissions\``);
        await queryRunner.query(`DROP TABLE \`permissions\``);
        await queryRunner.query(`DROP TABLE \`user_role_permissions\``);
    }

}

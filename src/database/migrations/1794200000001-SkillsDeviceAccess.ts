import { MigrationInterface, QueryRunner } from 'typeorm';

export class SkillsDeviceAccess1794200000001 implements MigrationInterface {
  name = 'SkillsDeviceAccess1794200000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "beneficiary_skills_profiles" ADD COLUMN IF NOT EXISTS "deviceAccess" character varying`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "beneficiary_skills_profiles" DROP COLUMN IF EXISTS "deviceAccess"`);
  }
}

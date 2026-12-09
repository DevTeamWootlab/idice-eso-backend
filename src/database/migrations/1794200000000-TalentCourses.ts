import { MigrationInterface, QueryRunner } from 'typeorm';
import { TALENT_COURSES } from '../seeds/talent-courses';

export class TalentCourses1794200000000 implements MigrationInterface {
  name = 'TalentCourses1794200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const previouslyActive: { id: string }[] = await queryRunner.query(
      `SELECT "id" FROM "courses" WHERE "isActive" = true AND "deleted_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "courses_retired_1794200000000" ("id" uuid PRIMARY KEY)`,
    );
    for (const { id } of previouslyActive) {
      await queryRunner.query(
        `INSERT INTO "courses_retired_1794200000000" ("id") VALUES ($1) ON CONFLICT DO NOTHING`,
        [id],
      );
    }
    await queryRunner.query(`UPDATE "courses" SET "isActive" = false WHERE "isActive" = true`);
    for (const [title, tier, weeks] of TALENT_COURSES) {
      await queryRunner.query(
        `INSERT INTO "courses" ("title", "tier", "durationWeeks", "isActive")
         VALUES ($1, $2, $3, true)
         ON CONFLICT ("title", "tier") DO UPDATE SET "isActive" = true, "durationWeeks" = EXCLUDED."durationWeeks", "deleted_at" = NULL`,
        [title, tier, weeks],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [title, tier] of TALENT_COURSES) {
      await queryRunner.query(`UPDATE "courses" SET "isActive" = false WHERE "title" = $1 AND "tier" = $2`, [title, tier]);
    }
    await queryRunner.query(
      `UPDATE "courses" SET "isActive" = true WHERE "id" IN (SELECT "id" FROM "courses_retired_1794200000000")`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "courses_retired_1794200000000"`);
  }
}

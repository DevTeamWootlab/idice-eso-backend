import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReferralLinks1797400000000 implements MigrationInterface {
  name = 'ReferralLinks1797400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "referral_links" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "version" integer NOT NULL DEFAULT '1', "kind" character varying(20) NOT NULL, "name" character varying(200) NOT NULL, "email" character varying(254) NOT NULL, "code" character varying(16) NOT NULL, "applicationId" uuid, "isActive" boolean NOT NULL DEFAULT true, "createdById" uuid, "lastEmailedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_ba9165a54bafa386574ba5a8a6a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_referral_links_applicationId" ON "referral_links" ("applicationId")`,
    );
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_referral_links_code" ON "referral_links" ("code")`);
    await queryRunner.query(`ALTER TABLE "beneficiaries" ADD COLUMN IF NOT EXISTS "referralLinkId" uuid`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_beneficiaries_referralLinkId" ON "beneficiaries" ("referralLinkId")`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaries" ADD CONSTRAINT "FK_6295d615c51def5d4752f469483" FOREIGN KEY ("referralLinkId") REFERENCES "referral_links"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "beneficiaries" DROP CONSTRAINT IF EXISTS "FK_6295d615c51def5d4752f469483"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_beneficiaries_referralLinkId"`);
    await queryRunner.query(`ALTER TABLE "beneficiaries" DROP COLUMN IF EXISTS "referralLinkId"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_referral_links_code"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_referral_links_applicationId"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "referral_links"`);
  }
}

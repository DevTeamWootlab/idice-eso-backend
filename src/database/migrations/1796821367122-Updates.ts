import { MigrationInterface, QueryRunner } from "typeorm";

export class Updates1796821367122 implements MigrationInterface {
    name = 'Updates1796821367122'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_6cd5283182ba7eca72722e7d15"`);
        await queryRunner.query(`CREATE TABLE "monthly_reports" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "version" integer NOT NULL DEFAULT '1', "applicationId" uuid NOT NULL, "institutionId" uuid NOT NULL, "reportMonth" character varying(7) NOT NULL, "fileUrl" character varying, "fileName" character varying, "isNil" boolean NOT NULL DEFAULT false, "beneficiaryCount" integer, "submittedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "submittedById" uuid NOT NULL, CONSTRAINT "PK_6d42f2bb59ee092e3349e2b8992" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_monthly_reports_application_institution_month" ON "monthly_reports"  ("applicationId", "institutionId", "reportMonth") `);
        await queryRunner.query(`ALTER TABLE "matches" ADD "overriddenApplicationId" uuid`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "overrideReason" text`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "assignedByUserId" uuid`);
        await queryRunner.query(`CREATE TYPE "public"."cohorts_pillar_enum" AS ENUM('SKILLS', 'INCUBATION', 'ACCELERATION')`);
        await queryRunner.query(`ALTER TABLE "cohorts" ADD "pillar" "public"."cohorts_pillar_enum" NOT NULL DEFAULT 'SKILLS'`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "temporaryPasswordHash"`);
        await queryRunner.query(`ALTER TABLE "users" ADD "temporaryPasswordHash" character varying`);
        await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "mustChangePassword" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "beneficiary_skills_profiles" DROP COLUMN "deviceAccess"`);
        await queryRunner.query(`ALTER TABLE "beneficiary_skills_profiles" ADD "deviceAccess" character varying`);
        await queryRunner.query(`ALTER TABLE "beneficiary_incubation_profiles" DROP COLUMN "currentStage"`);
        await queryRunner.query(`DROP TYPE "public"."beneficiary_incubation_profiles_currentstage_enum"`);
        await queryRunner.query(`ALTER TABLE "beneficiary_incubation_profiles" ADD "currentStage" character varying`);
        await queryRunner.query(`ALTER TABLE "beneficiary_incubation_profiles" DROP COLUMN "details"`);
        await queryRunner.query(`ALTER TABLE "beneficiary_incubation_profiles" ADD "details" jsonb`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" DROP COLUMN "firstName"`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" ADD "firstName" character varying`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" DROP COLUMN "middleName"`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" ADD "middleName" character varying`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" DROP COLUMN "lastName"`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" ADD "lastName" character varying`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" DROP COLUMN "studentLevel"`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" ADD "studentLevel" character varying`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" DROP COLUMN "informationAccurateConfirmed"`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" ADD "informationAccurateConfirmed" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" DROP COLUMN "falseInformationAcknowledged"`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" ADD "falseInformationAcknowledged" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" DROP COLUMN "signatureName"`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" ADD "signatureName" character varying`);
        await queryRunner.query(`ALTER TABLE "beneficiary_acceleration_profiles" ALTER COLUMN "cacRegistrationNumber" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "beneficiary_acceleration_profiles" ALTER COLUMN "yearFounded" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "beneficiary_acceleration_profiles" ALTER COLUMN "primaryGrowthChallenge" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "beneficiary_acceleration_profiles" DROP COLUMN "details"`);
        await queryRunner.query(`ALTER TABLE "beneficiary_acceleration_profiles" ADD "details" jsonb`);
        await queryRunner.query(`ALTER TABLE "matches" DROP CONSTRAINT "FK_5eb55afa42477e208143d5a9206"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP CONSTRAINT "REL_5eb55afa42477e208143d5a920"`);
        await queryRunner.query(`ALTER TYPE "public"."matches_status_enum" ADD VALUE 'AWAITING_APPROVAL'`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "source"`);
        await queryRunner.query(`CREATE TYPE "public"."matches_source_enum" AS ENUM('SYSTEM', 'MANUAL')`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "source" "public"."matches_source_enum" NOT NULL DEFAULT 'SYSTEM'`);
        await queryRunner.query(`CREATE INDEX "IDX_matches_applicationId" ON "matches"  ("applicationId") `);
        await queryRunner.query(`ALTER TABLE "matches" ADD CONSTRAINT "FK_5eb55afa42477e208143d5a9206" FOREIGN KEY ("applicationId") REFERENCES "applications"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "matches" DROP CONSTRAINT "FK_5eb55afa42477e208143d5a9206"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_matches_applicationId"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "source"`);
        await queryRunner.query(`DROP TYPE "public"."matches_source_enum"`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "source" text`);
        await queryRunner.query(`CREATE TYPE "public"."matches_status_enum_old" AS ENUM('GENERATED', 'ACCEPTED', 'REJECTED')`);
        await queryRunner.query(`ALTER TABLE "matches" ALTER COLUMN "status" TYPE "public"."matches_status_enum_old" USING "status"::"text"::"public"."matches_status_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."matches_status_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."matches_status_enum_old" RENAME TO "matches_status_enum"`);
        await queryRunner.query(`ALTER TABLE "matches" ADD CONSTRAINT "REL_5eb55afa42477e208143d5a920" UNIQUE ("applicationId")`);
        await queryRunner.query(`ALTER TABLE "matches" ADD CONSTRAINT "FK_5eb55afa42477e208143d5a9206" FOREIGN KEY ("applicationId") REFERENCES "applications"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "beneficiary_acceleration_profiles" DROP COLUMN "details"`);
        await queryRunner.query(`ALTER TABLE "beneficiary_acceleration_profiles" ADD "details" text`);
        await queryRunner.query(`ALTER TABLE "beneficiary_acceleration_profiles" ALTER COLUMN "primaryGrowthChallenge" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "beneficiary_acceleration_profiles" ALTER COLUMN "yearFounded" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "beneficiary_acceleration_profiles" ALTER COLUMN "cacRegistrationNumber" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" DROP COLUMN "signatureName"`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" ADD "signatureName" text`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" DROP COLUMN "falseInformationAcknowledged"`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" ADD "falseInformationAcknowledged" text`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" DROP COLUMN "informationAccurateConfirmed"`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" ADD "informationAccurateConfirmed" text`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" DROP COLUMN "studentLevel"`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" ADD "studentLevel" text`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" DROP COLUMN "lastName"`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" ADD "lastName" text`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" DROP COLUMN "middleName"`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" ADD "middleName" text`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" DROP COLUMN "firstName"`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" ADD "firstName" text`);
        await queryRunner.query(`ALTER TABLE "beneficiary_incubation_profiles" DROP COLUMN "details"`);
        await queryRunner.query(`ALTER TABLE "beneficiary_incubation_profiles" ADD "details" text`);
        await queryRunner.query(`ALTER TABLE "beneficiary_incubation_profiles" DROP COLUMN "currentStage"`);
        await queryRunner.query(`CREATE TYPE "public"."beneficiary_incubation_profiles_currentstage_enum" AS ENUM('IDEA', 'CONCEPT', 'EARLY_PROTOTYPE', 'Early MVP')`);
        await queryRunner.query(`ALTER TABLE "beneficiary_incubation_profiles" ADD "currentStage" "public"."beneficiary_incubation_profiles_currentstage_enum" NOT NULL`);
        await queryRunner.query(`ALTER TABLE "beneficiary_skills_profiles" DROP COLUMN "deviceAccess"`);
        await queryRunner.query(`ALTER TABLE "beneficiary_skills_profiles" ADD "deviceAccess" text`);
        await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "mustChangePassword" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "temporaryPasswordHash"`);
        await queryRunner.query(`ALTER TABLE "users" ADD "temporaryPasswordHash" text`);
        await queryRunner.query(`ALTER TABLE "cohorts" DROP COLUMN "pillar"`);
        await queryRunner.query(`DROP TYPE "public"."cohorts_pillar_enum"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "assignedByUserId"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "overrideReason"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "overriddenApplicationId"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_monthly_reports_application_institution_month"`);
        await queryRunner.query(`DROP TABLE "monthly_reports"`);
        await queryRunner.query(`CREATE INDEX "IDX_6cd5283182ba7eca72722e7d15" ON "in_app_notifications" USING btree ("userId", "readAt") `);
    }

}

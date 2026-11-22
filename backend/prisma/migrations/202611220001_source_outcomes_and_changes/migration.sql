-- AlterTable
ALTER TABLE "SourceExecution" ADD COLUMN     "baselineScanId" UUID,
ADD COLUMN     "changeSummary" JSONB,
ADD COLUMN     "outcome" TEXT;

-- AlterTable
ALTER TABLE "Observation" ADD COLUMN     "changeStatus" TEXT NOT NULL DEFAULT 'baseline',
ADD COLUMN     "isNewEntity" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "previousObservationId" UUID;

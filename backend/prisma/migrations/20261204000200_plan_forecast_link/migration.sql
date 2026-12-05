-- AlterTable
ALTER TABLE `KitchenPlan` ADD COLUMN `forecastRunId` INTEGER NULL;

-- CreateIndex
CREATE INDEX `KitchenPlan_businessDate_idx` ON `KitchenPlan`(`businessDate`);

-- AddForeignKey
ALTER TABLE `KitchenPlan` ADD CONSTRAINT `KitchenPlan_forecastRunId_fkey` FOREIGN KEY (`forecastRunId`) REFERENCES `ForecastRun`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


-- CreateTable
CREATE TABLE `ForecastRun` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `targetDate` DATE NOT NULL,
    `modelVersion` VARCHAR(40) NOT NULL,
    `dataHash` VARCHAR(64) NOT NULL,
    `status` VARCHAR(20) NOT NULL,
    `windowStart` DATE NULL,
    `windowEnd` DATE NULL,
    `createdById` INTEGER NULL,
    `result` JSON NOT NULL,
    `generatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ForecastRun_targetDate_generatedAt_idx`(`targetDate`, `generatedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ForecastRunItem` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `runId` INTEGER NOT NULL,
    `menuId` INTEGER NOT NULL,
    `status` VARCHAR(20) NOT NULL,
    `method` VARCHAR(20) NULL,
    `quantity` INTEGER NULL,
    `observations` INTEGER NOT NULL DEFAULT 0,

    INDEX `ForecastRunItem_menuId_idx`(`menuId`),
    UNIQUE INDEX `ForecastRunItem_runId_menuId_key`(`runId`, `menuId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ForecastRunItem` ADD CONSTRAINT `ForecastRunItem_runId_fkey` FOREIGN KEY (`runId`) REFERENCES `ForecastRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ForecastRunItem` ADD CONSTRAINT `ForecastRunItem_menuId_fkey` FOREIGN KEY (`menuId`) REFERENCES `MenuItem`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


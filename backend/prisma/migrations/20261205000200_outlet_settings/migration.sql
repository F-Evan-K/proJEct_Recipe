-- CreateTable
CREATE TABLE `OutletSetting` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `outletName` VARCHAR(100) NOT NULL DEFAULT 'Dapur Nusantara',
    `location` VARCHAR(100) NOT NULL DEFAULT 'Jakarta Selatan',
    `outletCode` VARCHAR(40) NOT NULL DEFAULT 'Outlet 01',
    `defaultBufferPercent` DECIMAL(5, 2) NOT NULL DEFAULT 0,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;


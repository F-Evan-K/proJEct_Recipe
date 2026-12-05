import { Body, Controller, Get, Put } from "@nestjs/common";
import { ApiProperty, ApiTags } from "@nestjs/swagger";
import { IsNumber, IsString, Matches, Max, MaxLength, Min } from "class-validator";
import { Transform } from "class-transformer";
import type { OutletSetting } from "@prisma/client";
import { AdminOnly } from "../auth/auth.guard";
import { PrismaService } from "../prisma.service";

const trim = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;

export class OutletSettingsDto {
  @Transform(trim) @IsString() @Matches(/\S/) @MaxLength(100) @ApiProperty()
  outletName: string;
  @Transform(trim) @IsString() @Matches(/\S/) @MaxLength(100) @ApiProperty()
  location: string;
  @Transform(trim) @IsString() @Matches(/\S/) @MaxLength(40) @ApiProperty()
  outletCode: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(50) @ApiProperty()
  defaultBufferPercent: number;
}

/** Defaults used until an admin saves the settings for the first time. */
export const DEFAULT_SETTINGS = {
  outletName: "Dapur Nusantara",
  location: "Jakarta Selatan",
  outletCode: "Outlet 01",
  defaultBufferPercent: 0,
};

const view = (s: OutletSetting | null) =>
  s
    ? {
        outletName: s.outletName,
        location: s.location,
        outletCode: s.outletCode,
        defaultBufferPercent: Number(s.defaultBufferPercent),
        updatedAt: s.updatedAt,
      }
    : { ...DEFAULT_SETTINGS, updatedAt: null };

@ApiTags("settings")
@Controller("settings")
export class SettingsController {
  constructor(private readonly db: PrismaService) {}

  @Get() async get() {
    return view(await this.db.outletSetting.findUnique({ where: { id: 1 } }));
  }

  @AdminOnly() @Put() async update(@Body() dto: OutletSettingsDto) {
    return view(
      await this.db.outletSetting.upsert({
        where: { id: 1 },
        create: { id: 1, ...dto },
        update: dto,
      }),
    );
  }
}

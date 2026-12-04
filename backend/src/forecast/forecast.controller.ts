import { BadRequestException, Body, Controller, Get, Post, Query, Req, ServiceUnavailableException, HttpException } from "@nestjs/common";
import { IsDateString, Matches } from "class-validator";
import type { Request } from "express";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma.service";
import { jakartaBusinessDate } from "../records/sale-rules";
import { evaluateForecasts } from "./evaluate";

export class ForecastDto {
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  targetDate: string;
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const dateOnly = (s: string) => new Date(s + "T00:00:00Z");
const validDate = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));

type MlItem = { menuId?: unknown; status?: unknown; method?: unknown; quantity?: unknown; observations?: unknown };
type MlResult = { status?: unknown; version?: unknown; dataHash?: unknown; windowStart?: unknown; windowEnd?: unknown; items?: unknown };

@Controller("forecast-runs")
export class ForecastController {
  private running = false;
  constructor(private readonly db: PrismaService) {}

  @Post()
  async run(@Body() dto: ForecastDto, @Req() request?: Request & { user?: { id: number } }) {
    const tomorrow = dateOnly(jakartaBusinessDate());
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    if (dto.targetDate !== tomorrow.toISOString().slice(0, 10))
      throw new BadRequestException("Versi ini hanya mengestimasi besok (Asia/Jakarta), setelah pencatatan hari ini selesai.");
    if (this.running) throw new HttpException("Forecast sedang diproses. Coba lagi nanti.", 429);
    this.running = true;
    try {
      const start = new Date(dto.targetDate + "T00:00:00Z");
      start.setUTCDate(start.getUTCDate() - 84);
      const { menus, sales } = await this.db.$transaction(async tx => {
        const menus = await tx.menuItem.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { id: "asc" } });
        if (menus.length > 20) throw new BadRequestException("Versi ini mendukung maksimal 20 menu aktif.");
        const sales = await tx.dailySale.findMany({
          where: { menuId: { in: menus.map(m => m.id) }, businessDate: { gte: start, lt: new Date(dto.targetDate + "T00:00:00Z") } },
          orderBy: [{ menuId: "asc" }, { businessDate: "asc" }],
          select: { menuId: true, businessDate: true, quantity: true, closed: true, stockout: true },
        });
        return { menus, sales };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
      const payload = { targetDate: dto.targetDate, menus, sales: sales.map(s => ({ ...s, businessDate: s.businessDate.toISOString().slice(0, 10) })) };
      const key = process.env.ML_SERVICE_KEY;
      if (!key) throw new ServiceUnavailableException("Isi ML_SERVICE_KEY di backend/.env dan ml-service/.env, lalu nyalakan layanan ML.");
      let response: Response;
      try {
        response = await fetch((process.env.ML_SERVICE_URL ?? "http://127.0.0.1:8000") + "/forecast", {
          method: "POST", headers: { "Content-Type": "application/json", "X-ML-Key": key },
          body: JSON.stringify(payload), signal: AbortSignal.timeout(30000),
        });
      } catch {
        throw new ServiceUnavailableException("Layanan forecasting belum berjalan atau melewati batas waktu. Data penjualan tetap tersimpan.");
      }
      if (response.status === 429)
        throw new HttpException("Layanan Python sedang menghitung evaluasi atau forecast lain. Coba lagi sebentar.", 429);
      if (!response.ok) throw new ServiceUnavailableException("Layanan forecasting gagal memproses data. Periksa layanan ML dan kunci koneksinya.");
      const result = (await response.json()) as MlResult;
      // Only keep complete model results; anything else is returned untouched.
      if (typeof result.version !== "string" || typeof result.dataHash !== "string" || !Array.isArray(result.items))
        return result;
      const saved = await this.save(dto.targetDate, result, new Set(menus.map(m => m.id)), request?.user?.id);
      return { ...result, runId: saved.id, generatedAt: saved.generatedAt.toISOString() };
    } finally {
      this.running = false;
    }
  }

  /** Keep the forecast the kitchen saw, so it can be compared with actual sales later. */
  private save(targetDate: string, result: MlResult, menuIds: Set<number>, userId?: number) {
    const items = (Array.isArray(result.items) ? (result.items as MlItem[]) : [])
      .filter(i => typeof i.menuId === "number" && menuIds.has(i.menuId))
      .map(i => ({
        menuId: i.menuId as number,
        status: String(i.status ?? "UNKNOWN").slice(0, 20),
        method: typeof i.method === "string" ? i.method.slice(0, 20) : null,
        quantity: Number.isInteger(i.quantity) && (i.quantity as number) >= 0 ? (i.quantity as number) : null,
        observations: Number.isInteger(i.observations) ? (i.observations as number) : 0,
      }));
    return this.db.forecastRun.create({
      data: {
        targetDate: dateOnly(targetDate),
        modelVersion: String(result.version ?? "unknown").slice(0, 40),
        dataHash: String(result.dataHash ?? "").slice(0, 64),
        status: String(result.status ?? "UNKNOWN").slice(0, 20),
        windowStart: validDate(result.windowStart) ? dateOnly(result.windowStart) : null,
        windowEnd: validDate(result.windowEnd) ? dateOnly(result.windowEnd) : null,
        createdById: userId ?? null,
        result: result as Prisma.InputJsonValue,
        items: { create: items },
      },
      select: { id: true, generatedAt: true },
    });
  }

  /** The latest saved forecast for a date, so leaving the page does not lose it. */
  @Get()
  async latest(@Query("targetDate") targetDate?: string) {
    if (!validDate(targetDate)) throw new BadRequestException("targetDate harus berformat YYYY-MM-DD.");
    const run = await this.db.forecastRun.findFirst({
      where: { targetDate: dateOnly(targetDate) },
      orderBy: [{ generatedAt: "desc" }, { id: "desc" }],
    });
    if (!run) return { run: null };
    return {
      run: {
        id: run.id,
        generatedAt: run.generatedAt.toISOString(),
        result: { ...(run.result as Prisma.JsonObject), runId: run.id, generatedAt: run.generatedAt.toISOString() },
      },
    };
  }
}

@Controller("forecast-evaluation")
export class ForecastEvaluationController {
  constructor(private readonly db: PrismaService) {}

  /** Predicted vs actual for saved forecasts (latest run per date and menu). */
  @Get()
  async evaluate(@Query("from") from?: string, @Query("to") to?: string) {
    const today = jakartaBusinessDate();
    const end = to ?? today;
    let start = from;
    if (!start) {
      const d = dateOnly(end);
      d.setUTCDate(d.getUTCDate() - 29);
      start = isoDate(d);
    }
    if (!validDate(start) || !validDate(end)) throw new BadRequestException("Tanggal harus berformat YYYY-MM-DD.");
    if (start > end) throw new BadRequestException("Tanggal awal harus sebelum tanggal akhir.");
    if ((dateOnly(end).getTime() - dateOnly(start).getTime()) / 86400000 > 180)
      throw new BadRequestException("Rentang evaluasi maksimal 180 hari.");
    const runs = await this.db.forecastRun.findMany({
      where: { targetDate: { gte: dateOnly(start), lte: dateOnly(end) } },
      orderBy: [{ generatedAt: "desc" }, { id: "desc" }],
      select: {
        id: true, targetDate: true, modelVersion: true,
        items: { where: { status: "READY", quantity: { not: null } }, select: { menuId: true, quantity: true, menu: { select: { name: true } } } },
      },
    });
    const seen = new Set<string>();
    const forecasts = [];
    for (const run of runs)
      for (const item of run.items) {
        const date = isoDate(run.targetDate), key = item.menuId + "|" + date;
        if (seen.has(key)) continue;
        seen.add(key);
        forecasts.push({ targetDate: date, menuId: item.menuId, name: item.menu.name, quantity: item.quantity as number, runId: run.id, modelVersion: run.modelVersion });
      }
    const sales = forecasts.length
      ? await this.db.dailySale.findMany({
          where: { menuId: { in: [...new Set(forecasts.map(f => f.menuId))] }, businessDate: { gte: dateOnly(start), lte: dateOnly(end) } },
          select: { menuId: true, businessDate: true, quantity: true, closed: true, stockout: true },
        })
      : [];
    return {
      from: start, to: end,
      ...evaluateForecasts(forecasts, sales.map(s => ({ ...s, businessDate: isoDate(s.businessDate) }))),
    };
  }
}

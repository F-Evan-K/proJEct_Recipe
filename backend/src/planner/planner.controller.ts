import { AdminOnly } from "../auth/auth.guard";
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  BadRequestException,
  Post,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import { PrismaService } from "../prisma.service";
import { PlanDto, PlanPreviewDto } from "../dto";
import { calculatePlan } from "./calculate";
@ApiTags("planner")
@Controller("kitchen-plans")
export class PlannerController {
  constructor(private readonly db: PrismaService) {}
  private async calculate(tx: Prisma.TransactionClient, dto: PlanPreviewDto) {
    const menus = await tx.menuItem.findMany({
      where: { id: { in: dto.items.map((i) => i.menuId) } },
      include: { recipe: { include: { ingredient: true } } },
    });
    return calculatePlan(dto.items, menus, {
      bufferPercent: dto.bufferPercent,
      incoming: dto.incoming,
    });
  }
  @Post("preview") preview(@Body() dto: PlanPreviewDto) {
    return this.db.$transaction((tx) => this.calculate(tx, dto), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
  }
  @Get() list(@Query("businessDate") businessDate?: string) {
    if (businessDate !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(businessDate))
      throw new BadRequestException("businessDate harus berformat YYYY-MM-DD.");
    return this.db.kitchenPlan.findMany({
      where: businessDate
        ? { businessDate: new Date(businessDate + "T00:00:00.000Z") }
        : undefined,
      take: 100,
      orderBy: { id: "desc" },
    });
  }
  @Get(":id") async get(@Param("id", ParseIntPipe) id: number) {
    const plan = await this.db.kitchenPlan.findUnique({ where: { id } });
    if (!plan) throw new NotFoundException("Plan not found");
    return plan;
  }
  @Post() create(@Body() dto: PlanDto) {
    const requestHash = createHash("sha256")
      .update(
        JSON.stringify({
          businessDate: dto.businessDate,
          items: [...dto.items].sort((a, b) => a.menuId - b.menuId),
          // Optional fields only join the hash when sent, so older clients
          // keep producing the same hash as before.
          ...(dto.bufferPercent != null && { bufferPercent: dto.bufferPercent }),
          ...(dto.incoming?.length && {
            incoming: [...dto.incoming].sort((a, b) => a.ingredientId - b.ingredientId),
          }),
          ...(dto.forecastRunId != null && { forecastRunId: dto.forecastRunId }),
        }),
      )
      .digest("hex");
    return this.db.$transaction(
      async (tx) => {
        const existing = await tx.kitchenPlan.findUnique({
          where: { idempotencyKey: dto.idempotencyKey },
        });
        if (existing) {
          if (existing.requestHash !== requestHash)
            throw new ConflictException(
              "Idempotency key already used for a different plan",
            );
          return existing;
        }
        if (
          dto.forecastRunId != null &&
          !(await tx.forecastRun.findUnique({ where: { id: dto.forecastRunId } }))
        )
          throw new BadRequestException("Forecast run not found");
        const snapshot = await this.calculate(tx, dto);
        return tx.kitchenPlan.create({
          data: {
            businessDate: new Date(dto.businessDate + "T00:00:00.000Z"),
            idempotencyKey: dto.idempotencyKey,
            requestHash,
            snapshot: snapshot as unknown as Prisma.InputJsonValue,
            forecastRunId: dto.forecastRunId ?? null,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }
  @AdminOnly() @Post(":id/approve") approve(
    @Param("id", ParseIntPipe) id: number,
  ) {
    return this.db.$transaction(async (tx) => {
      const plan = await tx.kitchenPlan.findUnique({ where: { id } });
      if (!plan) throw new NotFoundException("Plan not found");
      if (plan.status === "APPROVED") return plan;
      if (plan.status === "SUPERSEDED")
        throw new ConflictException("Rencana ini sudah digantikan rencana yang lebih baru.");
      // Only one approved plan per date: an earlier approval is kept for the
      // record but marked as superseded.
      await tx.kitchenPlan.updateMany({
        where: { businessDate: plan.businessDate, status: "APPROVED", id: { not: id } },
        data: { status: "SUPERSEDED" },
      });
      return tx.kitchenPlan.update({
        where: { id },
        data: { status: "APPROVED", approvedAt: new Date() },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
}

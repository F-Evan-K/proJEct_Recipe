import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  PayloadTooLargeException,
  Put,
  Res,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiConsumes, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { AdminOnly } from "../auth/auth.guard";
import { PrismaService } from "../prisma.service";
import { detectImageType, MAX_PHOTO_BYTES } from "./image";

type UploadedPhoto = { buffer: Buffer; size: number };

@ApiTags("catalog")
@Controller("menus/:id/photo")
export class MenuPhotoController {
  constructor(private readonly db: PrismaService) {}

  @Get() async photo(
    @Param("id", ParseIntPipe) id: number,
    @Res() res: Response,
  ) {
    const photo = await this.db.menuPhoto.findUnique({ where: { menuId: id } });
    if (!photo) throw new NotFoundException("Menu belum punya foto.");
    res.set({
      "Content-Type": photo.mimeType,
      "Content-Length": String(photo.size),
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    });
    res.end(Buffer.from(photo.data));
  }

  @AdminOnly()
  @Put()
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(
    FileInterceptor("photo", {
      limits: { fileSize: MAX_PHOTO_BYTES + 1, files: 1 },
    }),
  )
  async upload(
    @Param("id", ParseIntPipe) id: number,
    @UploadedFile() file?: UploadedPhoto,
  ) {
    if (!file) throw new BadRequestException("Pilih file foto (field 'photo').");
    if (file.size > MAX_PHOTO_BYTES)
      throw new PayloadTooLargeException("Foto maksimal 1 MB.");
    const mimeType = detectImageType(file.buffer);
    if (!mimeType)
      throw new BadRequestException("Foto harus berformat JPEG, PNG, atau WebP.");
    if (!(await this.db.menuItem.findUnique({ where: { id } })))
      throw new NotFoundException("Menu not found");
    const data = new Uint8Array(file.buffer);
    const saved = await this.db.menuPhoto.upsert({
      where: { menuId: id },
      create: { menuId: id, mimeType, size: file.size, data },
      update: { mimeType, size: file.size, data },
      select: { menuId: true, mimeType: true, size: true, updatedAt: true },
    });
    return saved;
  }

  @AdminOnly() @Delete() async remove(@Param("id", ParseIntPipe) id: number) {
    const { count } = await this.db.menuPhoto.deleteMany({ where: { menuId: id } });
    if (!count) throw new NotFoundException("Menu belum punya foto.");
    return { deleted: true };
  }
}

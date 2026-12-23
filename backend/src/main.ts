import "dotenv/config";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule, configureApp } from "./app";
import { BacktestService } from "./forecast/backtest.service";
async function bootstrap() {
  if (!process.env.DATABASE_URL)
    throw Error(
      "DATABASE_URL missing. Copy backend/.env.example to backend/.env and configure MySQL.",
    );
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  // Di Vercel, IP pengunjung datang lewat proxy; tanpa ini batas login dihitung bersama untuk semua orang.
  if (process.env.VERCEL) app.getHttpAdapter().getInstance().set("trust proxy", true);
  const config = new DocumentBuilder()
    .setTitle("KitchenFlow API")
    .setDescription(
      "Single-outlet API with session login, owner approval, sales import, and forecasting through the local Python service.",
    )
    .setVersion("0.2.0")
    .addApiKey(
      { type: "apiKey", in: "header", name: "X-KitchenFlow-Request" },
      "requestProtection",
    )
    .build();
  SwaggerModule.setup(
    "api/docs",
    app,
    SwaggerModule.createDocument(app, config),
  );
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw Error("Invalid PORT");
  // Di Vercel alamatnya diatur platform; di laptop tetap hanya bisa dibuka dari komputer ini.
  await (process.env.VERCEL ? app.listen(port) : app.listen(port, "127.0.0.1"));
  app.get(BacktestService).start();
  console.log("KitchenFlow API: http://127.0.0.1:" + port + "/api/docs");
}
bootstrap().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

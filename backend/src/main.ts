import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { confianzaProxy, validarEntorno } from './config/entorno';

async function bootstrap() {
  validarEntorno(); // no arranca con una configuración insegura
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix('api');
  // Detrás de un proxy (nginx, balanceador) la IP real viene en X-Forwarded-For: sin esto, el límite de
  // intentos y la bitácora verían siempre la IP del proxy.
  app.set('trust proxy', confianzaProxy(process.env.TRUST_PROXY));
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: process.env.APP_URL,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableShutdownHooks(); // cierra conexiones al detener el contenedor
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();

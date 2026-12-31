import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { validateRuntimeEnv } from './common/env.validation';

async function bootstrap() {
  validateRuntimeEnv();

  const app = await NestFactory.create(AppModule);

  app.use(helmet());
  app.setGlobalPrefix('api/v1');

  const rawCors = process.env.CORS_ORIGIN?.trim();
  const isWildcardCors = rawCors === '*';
  const corsOrigins = isWildcardCors
    ? '*'
    : rawCors
      ? rawCors
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean)
      : [
          'http://localhost:5000',
          'http://localhost:3000',
          'http://localhost:8080',
          'http://127.0.0.1:5000',
          'http://127.0.0.1:3000',
          'http://127.0.0.1:8080',
        ];

  app.enableCors({
    origin: corsOrigins,
    credentials: !isWildcardCors,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  if (process.env.NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('ERAD Clinic Management API')
      .setDescription('Enterprise multi-tenant clinic & medical center SaaS REST API')
      .setVersion('1.0.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`ERAD Clinic API listening on port ${port}`);
}

bootstrap();

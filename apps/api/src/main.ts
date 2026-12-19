import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './module.js';
import { readConfig } from './config.js';

const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter({ bodyLimit: 1024 * 1024 }));
app.setGlobalPrefix('v1');
const document = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('LetMeRep API').setVersion('0.1.0').addBearerAuth().build());
SwaggerModule.setup('v1/openapi', app, document);
await app.listen({ host: '0.0.0.0', port: readConfig().PORT });

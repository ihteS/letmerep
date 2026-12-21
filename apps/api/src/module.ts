import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Db } from './db.js';
import { AuthGuard } from './auth.js';
import { HealthController, MeController, TrainerController } from './routes.js';
import { WorkoutController } from './workouts.js';

@Module({
  controllers: [HealthController, MeController, TrainerController, WorkoutController],
  providers: [Db, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}

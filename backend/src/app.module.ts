import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaService } from './prisma.service';
import { EvolutionModule } from './evolution/evolution.module';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), EvolutionModule],
  controllers: [AppController],
  providers: [AppService, PrismaService],
})
export class AppModule {}

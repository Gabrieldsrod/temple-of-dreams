import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AiGmController } from './ai-gm.controller.js';
import { AiGmService } from './ai-gm.service.js';

@Module({
  imports: [AuthModule],
  controllers: [AiGmController],
  providers: [AiGmService],
  exports: [AiGmService],
})
export class AiGmModule {}

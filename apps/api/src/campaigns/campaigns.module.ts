import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { RulesetsModule } from '../rulesets/rulesets.module.js';
import { CampaignsController } from './campaigns.controller.js';
import { CampaignsService } from './campaigns.service.js';

@Module({
  imports: [AuthModule, RulesetsModule],
  controllers: [CampaignsController],
  providers: [CampaignsService],
  exports: [CampaignsService],
})
export class CampaignsModule {}

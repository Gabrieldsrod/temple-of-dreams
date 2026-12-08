import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  CreateCampaignRequestSchema,
  CreateCharacterRequestSchema,
  SubmitActionCommandSchema,
  type CreateCampaignRequest,
  type CreateCharacterRequest,
  type SubmitActionCommand,
} from '@temple-of-dreams/shared';
import { AuthGuard, type AuthenticatedUser } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { CampaignsService } from './campaigns.service.js';

@Controller('campaigns')
@UseGuards(AuthGuard)
export class CampaignsController {
  constructor(private readonly campaignsService: CampaignsService) {}

  @Get()
  listCampaigns(@CurrentUser() user: AuthenticatedUser) {
    return this.campaignsService.listUserCampaigns(user.id);
  }

  @Post()
  createCampaign(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateCampaignRequestSchema))
    body: CreateCampaignRequest,
  ) {
    return this.campaignsService.createCampaign(user.id, body);
  }

  @Get(':id/state')
  getCampaignState(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.campaignsService.getCampaignState(id, user.id);
  }

  @Post(':id/characters')
  createCharacter(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateCharacterRequestSchema))
    body: CreateCharacterRequest,
  ) {
    return this.campaignsService.createCharacter(id, user.id, body);
  }

  @Post(':id/actions')
  submitAction(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(SubmitActionCommandSchema))
    body: SubmitActionCommand,
  ) {
    return this.campaignsService.submitAction(id, user.id, body);
  }
}

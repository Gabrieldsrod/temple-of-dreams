import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  GmStreamRequestSchema,
  type GmStreamEvent,
  type GmStreamRequest,
} from '@temple-of-dreams/shared';
import type { Response } from 'express';
import { AuthGuard, type AuthenticatedUser } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AiGmService } from './ai-gm.service.js';

@Controller('campaigns/:id/gm')
@UseGuards(AuthGuard)
export class AiGmController {
  constructor(private readonly aiGmService: AiGmService) {}

  @Post('stream')
  async streamGmTurn(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) campaignId: string,
    @Body(new ZodValidationPipe(GmStreamRequestSchema))
    body: GmStreamRequest,
    @Res() res: Response,
  ) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const emit = (event: GmStreamEvent) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      }
    };

    try {
      await this.aiGmService.handleGmStream(
        campaignId,
        user.id,
        body,
        emit,
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Erro ao processar resposta do Mestre IA.';
      emit({ type: 'error', message });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  }
}

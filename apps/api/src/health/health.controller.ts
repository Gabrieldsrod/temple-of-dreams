import { Controller, Get } from '@nestjs/common';
import {
  HealthResponseSchema,
  type HealthResponse,
} from '@temple-of-dreams/shared';
import { DatabaseService } from '../database/database.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly databaseService: DatabaseService) {}

  @Get()
  async getHealth(): Promise<HealthResponse> {
    const database = await this.databaseService.checkHealth();

    return HealthResponseSchema.parse({
      status: 'ok',
      service: 'api',
      timestamp: new Date().toISOString(),
      database,
    });
  }
}

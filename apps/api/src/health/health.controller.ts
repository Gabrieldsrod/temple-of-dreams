import { Controller, Get } from '@nestjs/common';
import {
  HealthResponseSchema,
  type HealthResponse,
} from '@temple-of-dreams/shared';

@Controller('health')
export class HealthController {
  @Get()
  getHealth(): HealthResponse {
    return HealthResponseSchema.parse({
      status: 'ok',
      service: 'api',
      timestamp: new Date().toISOString(),
    });
  }
}

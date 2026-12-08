import { Test, TestingModule } from '@nestjs/testing';
import { DatabaseService } from '../database/database.service.js';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  let healthController: HealthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: DatabaseService,
          useValue: {
            checkHealth: async () => 'up' as const,
          },
        },
      ],
    }).compile();

    healthController = module.get<HealthController>(HealthController);
  });

  it('should return ok status with service name, database status, and ISO timestamp', async () => {
    const result = await healthController.getHealth();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('api');
    expect(result.database).toBe('up');
    expect(Number.isNaN(Date.parse(result.timestamp))).toBe(false);
  });
});

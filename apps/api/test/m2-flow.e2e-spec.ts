import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { DatabaseService } from '../src/database/database.service.js';
import { campaigns, users } from '../src/database/schema.js';

describe('M2 Solo Campaign Flow (e2e)', () => {
  let app: INestApplication<App>;
  let databaseService: DatabaseService;
  const createdUserIds: string[] = [];
  const createdCampaignIds: string[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    databaseService = app.get(DatabaseService);
  });

  afterAll(async () => {
    if (databaseService.db) {
      for (const campaignId of createdCampaignIds) {
        await databaseService.db
          .delete(campaigns)
          .where(eq(campaigns.id, campaignId));
      }
      for (const userId of createdUserIds) {
        await databaseService.db.delete(users).where(eq(users.id, userId));
      }
    }
    await app.close();
  });

  it('runs register -> login -> blueprint -> campaign -> character -> transactional actions -> optimistic lock -> Anti-F5 state', async () => {
    const uniqueEmail = `hero-${randomUUID()}@temple.dev`;

    // 1. Register & Login
    const registerRes = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: uniqueEmail,
        displayName: 'Aldric',
        password: 'password123',
      })
      .expect(201);

    const userId = registerRes.body.user.id as string;
    createdUserIds.push(userId);

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        email: uniqueEmail,
        password: 'password123',
      })
      .expect(200);

    const token = loginRes.body.accessToken as string;
    expect(typeof token).toBe('string');

    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    // 2. Official Blueprint Seed
    const blueprintsRes = await request(app.getHttpServer())
      .get('/blueprints')
      .expect(200);

    const officialBlueprint = (
      blueprintsRes.body as Array<{ id: string; title: string; isOfficial: boolean }>
    ).find((bp) => bp.isOfficial && bp.title === 'Santuário das Cinzas Submersas');
    expect(officialBlueprint).toBeDefined();

    // 3. Create Campaign from Official Blueprint
    const createCampaignRes = await request(app.getHttpServer())
      .post('/campaigns')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Expedição de Aldric',
        rulesetId: 'dnd-2024',
        blueprintId: officialBlueprint!.id,
      })
      .expect(201);

    const campaignId = createCampaignRes.body.campaign.id as string;
    createdCampaignIds.push(campaignId);
    expect(createCampaignRes.body.campaign.version).toBe(1);
    expect(createCampaignRes.body.campaign.lastSeq).toBe(1);

    // 4. Create Character validated by ruleset-dnd2024
    const createCharRes = await request(app.getHttpServer())
      .post(`/campaigns/${campaignId}/characters`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Aldric',
        mode: 'GUIDED',
        sheetData: {
          className: 'Fighter',
          species: 'Human',
          level: 1,
          abilities: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 },
          hp: { current: 12, max: 12, temp: 0 },
          armor: { type: 'MEDIUM', baseAc: 14, hasShield: true },
          proficientSkills: ['athletics', 'perception'],
          conditions: [],
        },
      })
      .expect(201);

    const characterId = createCharRes.body.id as string;
    expect(createCharRes.body.sheetData.derived.armorClass).toBe(18);

    // Fetch initial state to get cloned map ID
    const initialStateRes = await request(app.getHttpServer())
      .get(`/campaigns/${campaignId}/state`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const mapId = initialStateRes.body.maps[0].id as string;
    expect(initialStateRes.body.role).toBe('HOST');
    expect(initialStateRes.body.campaign.sceneState.party_position).toEqual({
      node_id: 'vila-oakhaven',
    });

    // 5. Transactional Action: MOVE_PARTY along connected exploration nodes
    const moveRes = await request(app.getHttpServer())
      .post(`/campaigns/${campaignId}/actions`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'MOVE_PARTY',
        expectedVersion: 1,
        mapId,
        targetNodeId: 'estrada-neblina',
      })
      .expect(201);

    expect(moveRes.body.campaign.version).toBe(2);
    expect(moveRes.body.campaign.lastSeq).toBe(2);
    expect(moveRes.body.event.eventType).toBe('MAP_MOVED');

    // 6. Optimistic Locking: stale expectedVersion: 1 must return 409 Conflict
    await request(app.getHttpServer())
      .post(`/campaigns/${campaignId}/actions`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'ROLL_DICE',
        expectedVersion: 1,
        characterId,
        formula: '1d20+5',
      })
      .expect(409);

    // 7. Valid ROLL_DICE with expectedVersion: 2
    const rollRes = await request(app.getHttpServer())
      .post(`/campaigns/${campaignId}/actions`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'ROLL_DICE',
        expectedVersion: 2,
        characterId,
        formula: '1d20+5',
      })
      .expect(201);

    expect(rollRes.body.campaign.version).toBe(3);
    expect(rollRes.body.event.eventType).toBe('DICE_ROLLED');

    // 8. Anti-F5 State Recovery
    const recoveredState = await request(app.getHttpServer())
      .get(`/campaigns/${campaignId}/state`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(recoveredState.body.campaign.version).toBe(3);
    expect(recoveredState.body.campaign.sceneState.party_position).toEqual({
      node_id: 'estrada-neblina',
    });
    expect(recoveredState.body.characters).toHaveLength(1);
    expect(recoveredState.body.events).toHaveLength(3);
  });
});

import {
  Injectable,
  NotFoundException,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { and, eq, or } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { blueprints } from '../database/schema.js';
import { OFFICIAL_SANTUARIO_BLUEPRINT } from './official-blueprint.seed.js';

@Injectable()
export class BlueprintsService implements OnModuleInit {
  constructor(private readonly databaseService: DatabaseService) {}

  async onModuleInit(): Promise<void> {
    if (!this.databaseService.db) {
      return;
    }
    try {
      await this.ensureOfficialBlueprintSeeded();
    } catch {
      // Allow API startup even if DB is temporarily unreachable
    }
  }

  private requireDb() {
    if (!this.databaseService.db) {
      throw new ServiceUnavailableException('Database is not configured');
    }
    return this.databaseService.db;
  }

  async ensureOfficialBlueprintSeeded() {
    const db = this.requireDb();
    const existing = await db
      .select()
      .from(blueprints)
      .where(
        and(
          eq(blueprints.isOfficial, true),
          eq(blueprints.title, OFFICIAL_SANTUARIO_BLUEPRINT.title),
        ),
      )
      .limit(1);

    if (existing[0]) {
      const [updated] = await db
        .update(blueprints)
        .set({
          premise: OFFICIAL_SANTUARIO_BLUEPRINT.premise,
          structure: OFFICIAL_SANTUARIO_BLUEPRINT.structure as unknown as Record<
            string,
            unknown
          >,
          updatedAt: new Date(),
        })
        .where(eq(blueprints.id, existing[0].id))
        .returning();
      return updated ?? existing[0];
    }

    const [created] = await db
      .insert(blueprints)
      .values({
        authorId: null,
        parentBlueprintId: null,
        rulesetId: OFFICIAL_SANTUARIO_BLUEPRINT.rulesetId,
        title: OFFICIAL_SANTUARIO_BLUEPRINT.title,
        premise: OFFICIAL_SANTUARIO_BLUEPRINT.premise,
        isOfficial: OFFICIAL_SANTUARIO_BLUEPRINT.isOfficial,
        isPublic: OFFICIAL_SANTUARIO_BLUEPRINT.isPublic,
        structure: OFFICIAL_SANTUARIO_BLUEPRINT.structure as unknown as Record<
          string,
          unknown
        >,
      })
      .returning();

    return created;
  }

  async listBlueprints() {
    const db = this.requireDb();
    await this.ensureOfficialBlueprintSeeded();

    return db
      .select()
      .from(blueprints)
      .where(or(eq(blueprints.isOfficial, true), eq(blueprints.isPublic, true)));
  }

  async getBlueprintById(id: string) {
    const db = this.requireDb();
    const [found] = await db
      .select()
      .from(blueprints)
      .where(eq(blueprints.id, id))
      .limit(1);

    if (!found) {
      throw new NotFoundException(`Blueprint "${id}" not found`);
    }
    return found;
  }
}

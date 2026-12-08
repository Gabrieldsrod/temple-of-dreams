import type {
  ActorType,
  CampaignEventType,
  CampaignMemberRole,
  CampaignStatus,
  FogOfWar,
  MapConfig,
  MapType,
  PendingInteraction,
  SceneState,
  TurnPhase,
} from '@temple-of-dreams/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from 'drizzle-orm/pg-core';

// 1. users
export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull(),
  passwordHash: text('password_hash'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// 2. blueprints
export const blueprints = pgTable(
  'blueprints',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    authorId: uuid('author_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    parentBlueprintId: uuid('parent_blueprint_id'),
    rulesetId: text('ruleset_id').notNull(),
    title: text('title').notNull(),
    premise: text('premise').notNull(),
    isOfficial: boolean('is_official').default(false).notNull(),
    isPublic: boolean('is_public').default(false).notNull(),
    structure: jsonb('structure').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    foreignKey({
      name: 'blueprints_parent_blueprint_id_fkey',
      columns: [t.parentBlueprintId],
      foreignColumns: [t.id],
    }).onDelete('set null'),
  ],
);

// 3. campaigns
export const campaigns = pgTable('campaigns', {
  id: uuid('id').defaultRandom().primaryKey(),
  blueprintId: uuid('blueprint_id').references(() => blueprints.id, {
    onDelete: 'set null',
  }),
  rulesetId: text('ruleset_id').notNull(),
  title: text('title').notNull(),
  status: text('status').$type<CampaignStatus>().notNull(),
  turnPhase: text('turn_phase').$type<TurnPhase>().notNull(),
  pendingInteraction: jsonb('pending_interaction').$type<PendingInteraction | null>(),
  sceneState: jsonb('scene_state').$type<SceneState>().notNull(),
  lastSeq: integer('last_seq').default(0).notNull(),
  version: integer('version').default(1).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// 4. campaign_members
export const campaignMembers = pgTable(
  'campaign_members',
  {
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').$type<CampaignMemberRole>().notNull(),
    joinedAt: timestamp('joined_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    primaryKey({
      name: 'campaign_members_pkey',
      columns: [t.campaignId, t.userId],
    }),
  ],
);

// 5. characters
export const characters = pgTable('characters', {
  id: uuid('id').defaultRandom().primaryKey(),
  campaignId: uuid('campaign_id')
    .notNull()
    .references(() => campaigns.id, { onDelete: 'cascade' }),
  controlledByUserId: uuid('controlled_by_user_id').references(
    () => users.id,
    { onDelete: 'set null' },
  ),
  rulesetId: text('ruleset_id').notNull(),
  name: text('name').notNull(),
  isSidekick: boolean('is_sidekick').default(false).notNull(),
  level: integer('level').default(1).notNull(),
  sheetData: jsonb('sheet_data').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// 6. sessions
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    sessionNumber: integer('session_number').notNull(),
    status: text('status').$type<'OPEN' | 'CLOSED'>().notNull(),
    recapSummary: text('recap_summary'),
    startedAt: timestamp('started_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('sessions_campaign_session_number_uidx').on(
      t.campaignId,
      t.sessionNumber,
    ),
  ],
);

// 7. campaign_events (Append-Only)
export const campaignEvents = pgTable(
  'campaign_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    actorType: text('actor_type').$type<ActorType>().notNull(),
    actorId: uuid('actor_id'),
    eventType: text('event_type').$type<CampaignEventType>().notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex('campaign_events_campaign_seq_uidx').on(t.campaignId, t.seq),
  ],
);

// 10. maps (declared before active_encounters for FK reference)
export const maps = pgTable(
  'maps',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    parentMapId: uuid('parent_map_id'),
    name: text('name').notNull(),
    mapType: text('map_type').$type<MapType>().notNull(),
    imageUrl: text('image_url'),
    config: jsonb('config').$type<MapConfig>().default({}).notNull(),
    fogOfWar: jsonb('fog_of_war').$type<FogOfWar>().default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    foreignKey({
      name: 'maps_parent_map_id_fkey',
      columns: [t.parentMapId],
      foreignColumns: [t.id],
    }).onDelete('set null'),
    index('maps_campaign_map_type_idx').on(t.campaignId, t.mapType),
  ],
);

// 8. active_encounters
export const activeEncounters = pgTable('active_encounters', {
  id: uuid('id').defaultRandom().primaryKey(),
  campaignId: uuid('campaign_id')
    .notNull()
    .unique()
    .references(() => campaigns.id, { onDelete: 'cascade' }),
  mapId: uuid('map_id').references(() => maps.id, { onDelete: 'set null' }),
  round: integer('round').default(1).notNull(),
  activeTurnIndex: integer('active_turn_index').default(0).notNull(),
  initiativeOrder: jsonb('initiative_order').$type<unknown[]>().notNull(),
  environmentTags: jsonb('environment_tags')
    .$type<string[]>()
    .default([])
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// 9. world_entities (Lorebook, Deeds & Vector Memory)
export const worldEntities = pgTable(
  'world_entities',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    entityType: text('entity_type').notNull(),
    name: text('name').notNull(),
    status: text('status').default('ACTIVE').notNull(),
    summary: text('summary').notNull(),
    metadata: jsonb('metadata')
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    embedding: vector('embedding', { dimensions: 768 }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('world_entities_campaign_type_status_idx').on(
      t.campaignId,
      t.entityType,
      t.status,
    ),
    index('world_entities_metadata_gin_idx').using('gin', t.metadata),
  ],
);

// 11. compendium_entries (SRD & Private PDF Imports)
export const compendiumEntries = pgTable(
  'compendium_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    rulesetId: text('ruleset_id').notNull(),
    ownerId: uuid('owner_id').references(() => users.id, {
      onDelete: 'cascade',
    }),
    sourceName: text('source_name').notNull(),
    entryType: text('entry_type').notNull(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    summary: text('summary'),
    data: jsonb('data').$type<Record<string, unknown>>().notNull(),
    embedding: vector('embedding', { dimensions: 768 }),
    isOfficial: boolean('is_official').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('compendium_entries_ruleset_type_idx').on(t.rulesetId, t.entryType),
    index('compendium_entries_owner_ruleset_idx').on(t.ownerId, t.rulesetId),
    uniqueIndex('compendium_entries_official_scope_uidx')
      .on(t.rulesetId, t.entryType, t.slug)
      .where(sql`${t.ownerId} IS NULL`),
    uniqueIndex('compendium_entries_private_scope_uidx')
      .on(t.ownerId, t.rulesetId, t.entryType, t.slug)
      .where(sql`${t.ownerId} IS NOT NULL`),
  ],
);

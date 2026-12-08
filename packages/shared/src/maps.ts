import { z } from 'zod';

export const MapTypeSchema = z.enum([
  'WORLD',
  'REGION',
  'ZONE',
  'TACTICAL_GRID',
]);
export type MapType = z.infer<typeof MapTypeSchema>;

export const PartyPositionSchema = z.object({
  node_id: z.string().min(1).optional(),
  zone_id: z.string().min(1).optional(),
  x: z.number().int().min(0).optional(),
  y: z.number().int().min(0).optional(),
});
export type PartyPosition = z.infer<typeof PartyPositionSchema>;

export const CombatantPositionSchema = z.object({
  zone_id: z.string().min(1).optional(),
  x: z.number().int().min(0).optional(),
  y: z.number().int().min(0).optional(),
});
export type CombatantPosition = z.infer<typeof CombatantPositionSchema>;

export const SceneClockSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  current: z.number().int().min(0),
  max: z.number().int().min(1),
});
export type SceneClock = z.infer<typeof SceneClockSchema>;

export const SceneStateSchema = z.object({
  location_id: z.string().min(1).nullable().default(null),
  description: z.string().default(''),
  tags: z.array(z.string()).default([]),
  clocks: z.array(SceneClockSchema).default([]),
  active_map_id: z.uuid().nullable().default(null),
  party_position: PartyPositionSchema.optional(),
});
export type SceneState = z.infer<typeof SceneStateSchema>;

export const ExplorationNodeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  x: z.number(),
  y: z.number(),
  child_map_id: z.uuid().nullable().optional(),
  connected_node_ids: z.array(z.string().min(1)).default([]),
});
export type ExplorationNode = z.infer<typeof ExplorationNodeSchema>;

export const ExplorationMapConfigSchema = z.object({
  nodes: z.array(ExplorationNodeSchema).default([]),
  default_node_id: z.string().min(1).optional(),
});
export type ExplorationMapConfig = z.infer<typeof ExplorationMapConfigSchema>;

export const ZoneAreaSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  tags: z.array(z.string()).default([]),
  adjacent_zone_ids: z.array(z.string().min(1)).default([]),
});
export type ZoneArea = z.infer<typeof ZoneAreaSchema>;

export const ZoneMapConfigSchema = z.object({
  zones: z.array(ZoneAreaSchema).default([]),
  default_zone_id: z.string().min(1).optional(),
});
export type ZoneMapConfig = z.infer<typeof ZoneMapConfigSchema>;

export const TacticalGridConfigSchema = z.object({
  width: z.number().int().min(1),
  height: z.number().int().min(1),
  cell_size_ft: z.number().int().min(1).default(5),
  blocked_cells: z
    .array(
      z.object({
        x: z.number().int().min(0),
        y: z.number().int().min(0),
      }),
    )
    .default([]),
});
export type TacticalGridConfig = z.infer<typeof TacticalGridConfigSchema>;

export const MapConfigSchema = z.union([
  TacticalGridConfigSchema,
  ZoneMapConfigSchema,
  ExplorationMapConfigSchema,
  z.record(z.string(), z.unknown()),
]);
export type MapConfig = z.infer<typeof MapConfigSchema>;

export const FogOfWarSchema = z.object({
  revealed_node_ids: z.array(z.string().min(1)).optional(),
  revealed_zone_ids: z.array(z.string().min(1)).optional(),
  revealed_cells: z
    .array(
      z.object({
        x: z.number().int().min(0),
        y: z.number().int().min(0),
      }),
    )
    .optional(),
});
export type FogOfWar = z.infer<typeof FogOfWarSchema>;

export const BlueprintInitialMapSchema = z.object({
  key: z.string().min(1),
  parent_map_key: z.string().min(1).nullable().optional(),
  name: z.string().min(1),
  map_type: MapTypeSchema,
  image_url: z.url().nullable().optional(),
  config: MapConfigSchema.default({}),
  fog_of_war: FogOfWarSchema.default({}),
});
export type BlueprintInitialMap = z.infer<typeof BlueprintInitialMapSchema>;

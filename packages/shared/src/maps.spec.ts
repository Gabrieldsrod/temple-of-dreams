import { describe, expect, it } from 'vitest';
import {
  BlueprintInitialMapSchema,
  CombatantPositionSchema,
  FogOfWarSchema,
  MapTypeSchema,
  SceneStateSchema,
  TacticalGridConfigSchema,
  ZoneMapConfigSchema,
} from './maps.js';

describe('@temple-of-dreams/shared map contracts', () => {
  it('validates all four unified map types', () => {
    expect(MapTypeSchema.parse('WORLD')).toBe('WORLD');
    expect(MapTypeSchema.parse('REGION')).toBe('REGION');
    expect(MapTypeSchema.parse('ZONE')).toBe('ZONE');
    expect(MapTypeSchema.parse('TACTICAL_GRID')).toBe('TACTICAL_GRID');
    expect(() => MapTypeSchema.parse('HEX_ONLY')).toThrow();
  });

  it('validates scene_state with active_map_id and party_position', () => {
    const parsed = SceneStateSchema.parse({
      location_id: 'tavern-main-hall',
      description: 'Uma taverna iluminada por velas.',
      tags: ['dim-light', 'crowded'],
      active_map_id: '11111111-1111-4111-8111-111111111111',
      party_position: { zone_id: 'hall-north', x: 3, y: 4 },
    });

    expect(parsed.active_map_id).toBe('11111111-1111-4111-8111-111111111111');
    expect(parsed.party_position).toEqual({ zone_id: 'hall-north', x: 3, y: 4 });
    expect(parsed.clocks).toEqual([]);
  });

  it('validates combatant spatial position, zone config, tactical grid, fog of war, and blueprint initial_maps', () => {
    expect(CombatantPositionSchema.parse({ zone_id: 'bridge', x: 5, y: 2 })).toEqual({
      zone_id: 'bridge',
      x: 5,
      y: 2,
    });

    const grid = TacticalGridConfigSchema.parse({ width: 20, height: 15 });
    expect(grid.cell_size_ft).toBe(5);

    const zones = ZoneMapConfigSchema.parse({
      zones: [{ id: 'entry', name: 'Entrada', tags: ['narrow'], adjacent_zone_ids: ['crypt'] }],
    });
    expect(zones.zones).toHaveLength(1);

    const fog = FogOfWarSchema.parse({
      revealed_node_ids: ['village'],
      revealed_cells: [{ x: 0, y: 0 }],
    });
    expect(fog.revealed_node_ids).toEqual(['village']);

    const initialMap = BlueprintInitialMapSchema.parse({
      key: 'world-map',
      parent_map_key: null,
      name: 'Vale dos Sonhos',
      map_type: 'REGION',
    });
    expect(initialMap.config).toEqual({});
  });
});

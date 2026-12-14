import { describe, expect, it } from 'vitest';
import type { ExplorationMapConfig, ZoneMapConfig } from '@temple-of-dreams/shared';
import {
  calculateGridDistanceFt,
  moveExplorationNode,
  moveZone,
  validateTacticalCellMove,
} from './navigation.js';

describe('core-engine spatial navigation', () => {
  const worldMap: ExplorationMapConfig = {
    default_node_id: 'village',
    nodes: [
      { id: 'village', label: 'Vila de Oakhaven', x: 10, y: 20, connected_node_ids: ['forest'] },
      { id: 'forest', label: 'Bosque Sombrio', x: 35, y: 40, connected_node_ids: ['ruins'] },
      { id: 'ruins', label: 'Ruínas Submersas', x: 70, y: 55, connected_node_ids: [] },
    ],
  };

  const zoneMap: ZoneMapConfig = {
    default_zone_id: 'nave',
    zones: [
      { id: 'nave', name: 'Nave Central', tags: ['dim-light'], adjacent_zone_ids: ['altar'] },
      { id: 'altar', name: 'Altar Alagado', tags: ['difficult-terrain', 'shallow-water'], adjacent_zone_ids: [] },
    ],
  };

  it('validates connected exploration nodes (bidirectional or explicit) and rejects jumps', () => {
    const moveToForest = moveExplorationNode(worldMap, 'village', 'forest');
    expect(moveToForest.node.id).toBe('forest');
    expect(moveToForest.revealedNodeIds).toEqual(['forest']);

    // Reverse move works via target/origin connectivity
    const backToVillage = moveExplorationNode(worldMap, 'forest', 'village');
    expect(backToVillage.node.id).toBe('village');

    expect(() => moveExplorationNode(worldMap, 'village', 'ruins')).toThrow();
    expect(() => moveExplorationNode(worldMap, 'village', 'missing')).toThrow();
  });

  it('validates adjacent zones and returns scene tags', () => {
    const moved = moveZone(zoneMap, 'nave', 'altar');
    expect(moved.zone.name).toBe('Altar Alagado');
    expect(moved.sceneTags).toEqual(['difficult-terrain', 'shallow-water']);
  });

  it('calculates D&D Chebyshev grid distance in feet and rejects non-positive cell size', () => {
    expect(calculateGridDistanceFt({ x: 2, y: 3 }, { x: 5, y: 5 })).toBe(15);
    expect(calculateGridDistanceFt({ x: 0, y: 0 }, { x: 0, y: 0 })).toBe(0);
    expect(() =>
      calculateGridDistanceFt({ x: 0, y: 0 }, { x: 1, y: 1 }, 0),
    ).toThrow();
  });

  it('validates tactical grid cell moves against bounds, blocked cells, and occupied cells', () => {
    const grid = {
      width: 16,
      height: 9,
      cell_size_ft: 5,
      blocked_cells: [{ x: 4, y: 2 }],
    };

    expect(
      validateTacticalCellMove({
        config: grid,
        from: { x: 3, y: 4 },
        to: { x: 5, y: 4 },
        occupiedCells: [{ x: 11, y: 3 }],
      }).distanceFt,
    ).toBe(10);

    expect(() =>
      validateTacticalCellMove({
        config: grid,
        from: { x: 3, y: 4 },
        to: { x: 4, y: 2 },
      }),
    ).toThrow(/blocked/i);

    expect(() =>
      validateTacticalCellMove({
        config: grid,
        from: { x: 3, y: 4 },
        to: { x: 11, y: 3 },
        occupiedCells: [{ x: 11, y: 3 }],
      }),
    ).toThrow(/occupied/i);

    expect(() =>
      validateTacticalCellMove({
        config: grid,
        from: { x: 3, y: 4 },
        to: { x: 16, y: 0 },
      }),
    ).toThrow(/outside/i);
  });
});

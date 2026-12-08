import type {
  ExplorationMapConfig,
  ExplorationNode,
  ZoneArea,
  ZoneMapConfig,
} from '@temple-of-dreams/shared';

export interface ExplorationMoveResult {
  node: ExplorationNode;
  revealedNodeIds: string[];
}

export interface ZoneMoveResult {
  zone: ZoneArea;
  sceneTags: string[];
  revealedZoneIds: string[];
}

export function moveExplorationNode(
  config: ExplorationMapConfig,
  fromNodeId: string | undefined,
  toNodeId: string,
): ExplorationMoveResult {
  const target = config.nodes.find((node) => node.id === toNodeId);
  if (!target) {
    throw new Error(`Exploration node "${toNodeId}" does not exist on this map`);
  }

  if (fromNodeId !== undefined && fromNodeId !== toNodeId) {
    const origin = config.nodes.find((node) => node.id === fromNodeId);
    if (!origin) {
      throw new Error(
        `Origin exploration node "${fromNodeId}" does not exist on this map`,
      );
    }
    const isConnected =
      origin.connected_node_ids.includes(toNodeId) ||
      target.connected_node_ids.includes(fromNodeId);

    if (!isConnected) {
      throw new Error(
        `Exploration node "${toNodeId}" is not connected to "${fromNodeId}"`,
      );
    }
  }

  return {
    node: target,
    revealedNodeIds: [target.id],
  };
}

export function moveZone(
  config: ZoneMapConfig,
  fromZoneId: string | undefined,
  toZoneId: string,
): ZoneMoveResult {
  const target = config.zones.find((zone) => zone.id === toZoneId);
  if (!target) {
    throw new Error(`Zone "${toZoneId}" does not exist on this map`);
  }

  if (fromZoneId !== undefined && fromZoneId !== toZoneId) {
    const origin = config.zones.find((zone) => zone.id === fromZoneId);
    if (!origin) {
      throw new Error(
        `Origin zone "${fromZoneId}" does not exist on this map`,
      );
    }
    const isAdjacent =
      origin.adjacent_zone_ids.includes(toZoneId) ||
      target.adjacent_zone_ids.includes(fromZoneId);

    if (!isAdjacent) {
      throw new Error(`Zone "${toZoneId}" is not adjacent to "${fromZoneId}"`);
    }
  }

  return {
    zone: target,
    sceneTags: [...target.tags],
    revealedZoneIds: [target.id],
  };
}

export function calculateGridDistanceFt(
  from: { x: number; y: number },
  to: { x: number; y: number },
  cellSizeFt = 5,
): number {
  if (cellSizeFt <= 0) {
    throw new Error('cellSizeFt must be greater than 0');
  }
  const dx = Math.abs(to.x - from.x);
  const dy = Math.abs(to.y - from.y);
  return Math.max(dx, dy) * cellSizeFt;
}

import type { BlueprintInitialMap } from '@temple-of-dreams/shared';

export interface OfficialBlueprintStructure {
  recommendedLevels: string;
  tone: string;
  openingNarration: string;
  startingLocationId: string;
  startingSceneDescription: string;
  startingSceneTags: string[];
  activePlotNodes: string[];
  initialMaps: BlueprintInitialMap[];
  initialEntities: Array<{
    entityType: 'NPC' | 'LOCATION' | 'FACTION' | 'QUEST';
    name: string;
    status: string;
    summary: string;
    metadata: Record<string, unknown>;
  }>;
}

export const OFFICIAL_SANTUARIO_BLUEPRINT = {
  rulesetId: 'dnd-2024',
  title: 'Santuário das Cinzas Submersas',
  premise:
    'Após o recuo inexplicável da maré cinzenta, um templo antigo emergiu sob as falésias próximas a Oakhaven. Batedores desapareceram e sinos de latão ecoam sob a água durante a madrugada.',
  isOfficial: true,
  isPublic: true,
  structure: {
    recommendedLevels: '1-3',
    tone: 'Dark fantasy arquitetônico e investigativo',
    openingNarration:
      'A chuva fina escorre pelas vigas de pedra de Oakhaven enquanto o sino de vigília marca a alvorada. Na praça coberta de névoa, o cronista Elias aguarda junto ao mapa da costa — as águas recuaram na noite passada, revelando a entrada do Santuário das Cinzas Submersas.',
    startingLocationId: 'vila-oakhaven',
    startingSceneDescription:
      'Praça de pedra úmida em Oakhaven, iluminada por lanternas de latão sob névoa costeira.',
    startingSceneTags: ['névoa-costeira', 'alvorada', 'zona-segura'],
    activePlotNodes: ['investigar-recuo-das-aguas', 'encontrar-batedores-desaparecidos'],
    initialMaps: [
      {
        key: 'costa-cinzenta',
        parent_map_key: null,
        name: 'Costa das Cinzas — Mapa de Exploração',
        map_type: 'REGION',
        image_url: '/maps/costa-cinzenta-region.jpg',
        config: {
          default_node_id: 'vila-oakhaven',
          nodes: [
            {
              id: 'vila-oakhaven',
              label: 'Vila de Oakhaven',
              x: 18,
              y: 52,
              connected_node_ids: ['estrada-neblina'],
            },
            {
              id: 'estrada-neblina',
              label: 'Estrada da Neblina',
              x: 42,
              y: 44,
              connected_node_ids: ['vila-oakhaven', 'portao-ruinas'],
            },
            {
              id: 'portao-ruinas',
              label: 'Portão das Falésias',
              x: 68,
              y: 36,
              connected_node_ids: ['estrada-neblina', 'santuario-submerso'],
            },
            {
              id: 'santuario-submerso',
              label: 'Santuário das Cinzas Submersas',
              x: 84,
              y: 58,
              connected_node_ids: ['portao-ruinas'],
            },
          ],
        },
        fog_of_war: {
          revealed_node_ids: ['vila-oakhaven', 'estrada-neblina'],
        },
      },
      {
        key: 'santuario-nave-tatico',
        parent_map_key: 'costa-cinzenta',
        name: 'Nave Submersa — Battlemap Tático',
        map_type: 'TACTICAL_GRID',
        image_url: '/maps/santuario-nave-battlemap.jpg',
        config: {
          width: 16,
          height: 9,
          cell_size_ft: 5,
          blocked_cells: [
            { x: 4, y: 2 },
            { x: 4, y: 6 },
            { x: 10, y: 2 },
            { x: 10, y: 6 },
          ],
        },
        fog_of_war: {},
      },
    ],
    initialEntities: [
      {
        entityType: 'NPC',
        name: 'Cronista Elias',
        status: 'ALIVE',
        summary:
          'Guardião idoso dos arquivos de Oakhaven que aguarda na praça junto ao mapa da costa.',
        metadata: {
          location_id: 'vila-oakhaven',
          discovered: true,
          voice_style: 'Voz pausada e grave, escolhe palavras precisas, observa detalhes',
          motivation: 'Descobrir o destino dos dois batedores enviados ao santuário',
        },
      },
      {
        entityType: 'QUEST',
        name: 'Os Batedores do Santuário',
        status: 'DORMANT',
        summary:
          'Seguir pela Estrada da Neblina até as falésias e descobrir o que aconteceu com os dois batedores desaparecidos.',
        metadata: {
          plot_node: 'encontrar-batedores-desaparecidos',
          discovered: false,
        },
      },
    ],
  } satisfies OfficialBlueprintStructure,
} as const;

import {
  AuthResponseSchema,
  HealthResponseSchema,
  type AuthResponse,
  type CreateCampaignRequest,
  type CreateCharacterRequest,
  type EncounterCombatant,
  type FogOfWar,
  type GmStreamEvent,
  type GmStreamRequest,
  type HealthResponse,
  type LoginRequest,
  type MapConfig,
  type MapType,
  type PendingInteraction,
  type RegisterRequest,
  type SceneState,
  type SubmitActionCommand,
  type TurnPhase,
  type UserProfile,
} from "@temple-of-dreams/shared";
import { getStoredToken } from "./auth";

const DEFAULT_API_URL = "http://localhost:3001";

export function getApiBaseUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? DEFAULT_API_URL;
}

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (options.auth) {
    const token = getStoredToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    headers,
    cache: "no-store",
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const payload = (await response.json()) as {
        message?: string | string[];
      };
      if (Array.isArray(payload.message)) {
        message = payload.message.join("; ");
      } else if (typeof payload.message === "string") {
        message = payload.message;
      }
    } catch {
      // ignore non-json error body
    }
    throw new ApiRequestError(message, response.status);
  }

  return (await response.json()) as T;
}

export async function fetchApiHealth(): Promise<HealthResponse> {
  const data = await apiFetch<unknown>("/health");
  return HealthResponseSchema.parse(data);
}

export async function registerUser(
  input: RegisterRequest,
): Promise<AuthResponse> {
  const data = await apiFetch<unknown>("/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return AuthResponseSchema.parse(data);
}

export async function loginUser(input: LoginRequest): Promise<AuthResponse> {
  const data = await apiFetch<unknown>("/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return AuthResponseSchema.parse(data);
}

export async function fetchMe(): Promise<UserProfile> {
  return apiFetch<UserProfile>("/auth/me", { auth: true });
}

export interface BlueprintRecord {
  id: string;
  rulesetId: string;
  title: string;
  premise: string;
  isOfficial: boolean;
  isPublic: boolean;
  structure: Record<string, unknown>;
}

export interface CampaignRecord {
  id: string;
  blueprintId: string | null;
  rulesetId: string;
  title: string;
  status: string;
  turnPhase: TurnPhase;
  pendingInteraction: PendingInteraction | null;
  sceneState: SceneState;
  lastSeq: number;
  version: number;
  role?: string;
  updatedAt: string;
}

export interface CharacterRecord {
  id: string;
  campaignId: string;
  controlledByUserId: string | null;
  rulesetId: string;
  name: string;
  isSidekick: boolean;
  level: number;
  sheetData: Record<string, unknown>;
}

export interface MapRecord {
  id: string;
  campaignId: string;
  parentMapId: string | null;
  name: string;
  mapType: MapType;
  imageUrl: string | null;
  config: MapConfig;
  fogOfWar: FogOfWar;
}

export interface CampaignEventItem {
  id: string;
  seq: number;
  actorType: string;
  actorId: string | null;
  eventType: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface WorldEntityItem {
  id: string;
  entityType: string;
  name: string;
  status: string;
  summary: string;
  metadata: Record<string, unknown>;
}

export interface CampaignStateResponse {
  role: string;
  campaign: CampaignRecord;
  activeSession: {
    id: string;
    sessionNumber: number;
    status: string;
  } | null;
  characters: CharacterRecord[];
  maps: MapRecord[];
  activeEncounter: {
    id: string;
    round: number;
    activeTurnIndex: number;
    initiativeOrder: EncounterCombatant[];
    environmentTags: string[];
  } | null;
  worldEntities: WorldEntityItem[];
  events: CampaignEventItem[];
}

export async function fetchBlueprints(): Promise<BlueprintRecord[]> {
  return apiFetch<BlueprintRecord[]>("/blueprints");
}

export async function fetchCampaigns(): Promise<CampaignRecord[]> {
  return apiFetch<CampaignRecord[]>("/campaigns", { auth: true });
}

export async function createCampaign(
  input: CreateCampaignRequest,
): Promise<{ campaign: CampaignRecord }> {
  return apiFetch<{ campaign: CampaignRecord }>("/campaigns", {
    method: "POST",
    auth: true,
    body: JSON.stringify(input),
  });
}

export async function createCharacter(
  campaignId: string,
  input: CreateCharacterRequest,
): Promise<CharacterRecord> {
  return apiFetch<CharacterRecord>(`/campaigns/${campaignId}/characters`, {
    method: "POST",
    auth: true,
    body: JSON.stringify(input),
  });
}

export async function fetchCampaignState(
  campaignId: string,
): Promise<CampaignStateResponse> {
  return apiFetch<CampaignStateResponse>(`/campaigns/${campaignId}/state`, {
    auth: true,
  });
}

export async function submitCampaignAction(
  campaignId: string,
  command: SubmitActionCommand,
): Promise<{ campaign: CampaignRecord; event: CampaignEventItem }> {
  return apiFetch<{ campaign: CampaignRecord; event: CampaignEventItem }>(
    `/campaigns/${campaignId}/actions`,
    {
      method: "POST",
      auth: true,
      body: JSON.stringify(command),
    },
  );
}

export async function streamGmTurn(
  campaignId: string,
  request: GmStreamRequest,
  onEvent: (event: GmStreamEvent) => void,
): Promise<void> {
  const headers = new Headers({
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  });
  const token = getStoredToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(
    `${getApiBaseUrl()}/campaigns/${campaignId}/gm/stream`,
    {
      method: "POST",
      headers,
      body: JSON.stringify(request),
      cache: "no-store",
    },
  );

  if (!response.ok || !response.body) {
    let message = `Falha na conexão com o Mestre IA (${response.status})`;
    try {
      const payload = (await response.json()) as { message?: string };
      if (typeof payload.message === "string") message = payload.message;
    } catch {
      // ignore
    }
    throw new ApiRequestError(message, response.status);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";

    for (const part of parts) {
      const lines = part.split("\n");
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) continue;
        try {
          const parsed = JSON.parse(jsonStr) as GmStreamEvent;
          onEvent(parsed);
        } catch {
          // ignore malformed SSE chunk
        }
      }
    }
  }
}

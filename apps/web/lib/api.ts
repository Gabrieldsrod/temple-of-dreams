import {
  HealthResponseSchema,
  type HealthResponse,
} from "@temple-of-dreams/shared";

const DEFAULT_API_URL = "http://localhost:3001";

export function getApiBaseUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? DEFAULT_API_URL;
}

export async function fetchApiHealth(): Promise<HealthResponse> {
  const response = await fetch(`${getApiBaseUrl()}/health`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`API health check failed with status ${response.status}`);
  }

  const data: unknown = await response.json();
  return HealthResponseSchema.parse(data);
}

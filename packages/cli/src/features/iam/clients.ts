import { apiFailure, type ApiResponse } from '@spotify-confidence/core';
import { checkResourceName, listResources, type ResourceType } from '@network/rest/index.js';

const CLIENTS: ResourceType = { service: 'iam', collection: 'clients' };

/**
 * Resolves each client, given as a display name or as `clients/<id>`, to its resource name.
 * Lists the account's clients at most once, and only when a display name is given.
 */
export async function resolveClients(
  token: string,
  clients: readonly string[],
): Promise<ApiResponse<string[]>> {
  const prefix = `${CLIENTS.collection}/`;
  for (const client of clients) {
    if (client.startsWith(prefix)) checkResourceName(client, CLIENTS);
  }
  if (clients.every((client) => client.startsWith(prefix))) return { ok: true, data: [...clients] };

  const listed = await listResources(token, CLIENTS, { all: true });
  if (!listed.ok) return listed;
  const known = listed.data[CLIENTS.collection] as Record<string, unknown>[];
  const resolved: string[] = [];
  for (const client of clients) {
    if (client.startsWith(prefix)) {
      resolved.push(client);
      continue;
    }
    const match = known.find((candidate) => candidate.displayName === client);
    if (!match) {
      const available = known.map((candidate) => candidate.displayName).join(', ');
      return apiFailure(`No client named "${client}". Available clients are: ${available}`);
    }
    resolved.push(String(match.name));
  }
  return { ok: true, data: resolved };
}

export async function resolveClient(token: string, client: string): Promise<ApiResponse<string>> {
  const resolved = await resolveClients(token, [client]);
  return resolved.ok ? { ok: true, data: resolved.data[0] } : resolved;
}

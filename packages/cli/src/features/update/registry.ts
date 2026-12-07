import { NPM_REGISTRY_LATEST_URL } from '@spotify-confidence/shared-kernel';

export async function fetchLatestVersion(): Promise<string> {
  const res = await fetch(NPM_REGISTRY_LATEST_URL);
  if (!res.ok) throw new Error(`Registry returned ${res.status}`);
  const data = (await res.json()) as { version: string };
  return data.version;
}

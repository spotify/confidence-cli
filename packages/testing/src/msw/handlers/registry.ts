import { http, HttpResponse } from 'msw';
import { NPM_REGISTRY_LATEST_URL as NPM_REGISTRY_URL } from '@spotify-confidence/shared-kernel';

export function registryReturns(version: string) {
  return http.get(NPM_REGISTRY_URL, () => HttpResponse.json({ version }));
}

export function registryFails() {
  return http.get(NPM_REGISTRY_URL, () => HttpResponse.error());
}

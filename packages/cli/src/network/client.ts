import { apiRequest as apiBase } from '@spotify-confidence/core';
import { withDebug } from '@utils/debug.js';

export const apiRequest = withDebug(apiBase, (opts) => `${opts.method ?? 'GET'} ${opts.path}`);

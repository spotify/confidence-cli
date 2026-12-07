import type { IdeId, PluginScope } from '@spotify-confidence/shared-kernel';
import { getIntegration } from '@spotify-confidence/core';

const SCOPED_IDE: IdeId = 'claude';

export function scopeDescription(): string {
  return `Installation scope (only supported for ${getIntegration(SCOPED_IDE).name})`;
}

export function resolveScope(argv: Record<string, unknown>): PluginScope {
  return (argv.scope as PluginScope | undefined) ?? 'project';
}

export function requireClaudeForScope(ideId: IdeId, scope: PluginScope): void {
  if (scope !== 'project' && ideId !== SCOPED_IDE) {
    throw new Error(
      `--scope is only supported for ${getIntegration(SCOPED_IDE).name} (got ${ideId}).`,
    );
  }
}

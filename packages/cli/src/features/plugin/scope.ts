import type { IdeId, PluginScope } from '@spotify-confidence/shared-kernel';

export function resolveScope(argv: Record<string, unknown>): PluginScope {
  return (argv.scope as PluginScope | undefined) ?? 'project';
}

export function requireClaudeForScope(ideId: IdeId, scope: PluginScope): void {
  if (scope !== 'project' && ideId !== 'claude') {
    throw new Error(`--scope is only supported for Claude Code (got ${ideId}).`);
  }
}

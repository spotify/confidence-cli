import { expect } from 'bun:test';
import { mcpToolCalls } from '@spotify-confidence/testing';

export function expectToolCall(name: string, args: unknown): void {
  expect(mcpToolCalls()).toContainEqual(expect.objectContaining({ name, arguments: args }));
}

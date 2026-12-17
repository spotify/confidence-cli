import { describe, it, expect } from 'bun:test';
import { SKILL_NAMES } from '@spotify-confidence/core';
import { buildChatPrompt, type ChatPromptInput } from '#ui/screens/done/chat-prompt.js';

function input(overrides: Partial<ChatPromptInput> = {}): ChatPromptInput {
  return {
    codeChanges: [],
    reportFile: null,
    connectedMcps: [],
    pluginInstalled: false,
    skillInvocation: (skill) => `/confidence:${skill}`,
    ...overrides,
  };
}

describe('buildChatPrompt', () => {
  it('asks to integrate when no code changes were made', () => {
    const sut = buildChatPrompt(input());
    expect(sut).toContain("I'd like to integrate Confidence");
  });

  it('summarises code changes when present', () => {
    const sut = buildChatPrompt(
      input({ codeChanges: ['Added @spotify-confidence/sdk', 'Created confidence.config.ts'] }),
    );

    expect(sut).toContain('Added @spotify-confidence/sdk');
    expect(sut).toContain('Created confidence.config.ts');
  });

  it('includes report file path when available', () => {
    const sut = buildChatPrompt(
      input({ codeChanges: ['change'], reportFile: 'CONFIDENCE_QUICKSTART.md' }),
    );
    expect(sut).toContain('CONFIDENCE_QUICKSTART.md');
  });

  it('warns about missing MCP tools when none connected', () => {
    const sut = buildChatPrompt(input());
    expect(sut).toContain("don't have Confidence MCP tools connected");
  });

  it('does not warn about MCP tools when connected', () => {
    const sut = buildChatPrompt(input({ connectedMcps: ['confidence-flags'] }));
    expect(sut).not.toContain("don't have Confidence MCP tools connected");
  });

  it.each(SKILL_NAMES)('includes the %s skill invocation when the plugin is installed', (skill) => {
    const sut = buildChatPrompt(input({ codeChanges: ['change'], pluginInstalled: true }));
    expect(sut).toContain(`/confidence:${skill}`);
  });

  it('formats skill invocations with the given IDE syntax', () => {
    const sut = buildChatPrompt(
      input({ codeChanges: ['change'], pluginInstalled: true, skillInvocation: (s) => `$${s}` }),
    );

    expect(sut).toContain('$setup-warehouse');
    expect(sut).not.toContain('confidence:');
  });

  it('does not mention skills when no plugin is installed', () => {
    const sut = buildChatPrompt(input({ codeChanges: ['change'] }));
    expect(sut).not.toContain('Confidence AI plugin');
  });
});

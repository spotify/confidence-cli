import { describe, it, expect, spyOn } from 'bun:test';
import { helpCommand } from '#commands/help.js';

describe('helpCommand', () => {
  it('prints help text to console', () => {
    const spy = spyOn(console, 'log').mockImplementation(() => {});
    const sut = helpCommand;

    sut.handler({} as never);

    const output = spy.mock.calls[0][0] as string;
    expect(output).toContain('confidence-quickstart');
    expect(output).toContain('confidence.spotify.com');
    spy.mockRestore();
  });
});

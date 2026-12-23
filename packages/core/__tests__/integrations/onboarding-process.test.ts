import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { waitFor } from '@spotify-confidence/testing/async';
import { createProjectDir } from '@spotify-confidence/testing/scaffold';
import { runOnboarding } from '#integrations/claude/onboarding.js';
import { runOnboarding as runCursor } from '#integrations/cursor/onboarding.js';

const { spawn } = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock('#exec/exec.js', () => ({ spawn }));

function callbacks() {
  return {
    onStdout: vi.fn(),
    onStderr: vi.fn(),
    onStatus: vi.fn(),
    onError: vi.fn(),
    onComplete: vi.fn(),
  };
}

function child() {
  return {
    stdin: { write: vi.fn(), end: vi.fn() },
    stdout: new Blob([]).stream(),
    stderr: new Blob([]).stream(),
    exited: Promise.resolve(0),
    kill: vi.fn(),
  };
}

const opts = { prompt: 'hello', projectDir: process.cwd() };

it('reports prompt file errors without starting onboarding', () => {
  using project = createProjectDir('empty');
  writeFileSync(join(project.path, '.confidence'), 'occupied');
  const events = callbacks();

  const sut = runCursor({ ...opts, projectDir: project.path }, events);

  expect(sut).toBeNull();
  expect(events.onError).toHaveBeenCalledWith(
    expect.stringContaining('.confidence'),
    expect.any(Error),
  );
  expect(spawn).not.toHaveBeenCalled();
});

it.each(['write', 'end', 'stdout'] as const)(
  'stops the agent and reports failure once when %s fails',
  async (stage) => {
    // Arrange
    const proc = child();
    const error = new Error('broken pipe');
    const events = callbacks();
    if (stage === 'write')
      proc.stdin.write.mockImplementation(() => {
        throw error;
      });
    if (stage === 'end') proc.stdin.end.mockRejectedValue(error);
    if (stage === 'stdout') proc.stdout = new ReadableStream({ start: (c) => c.error(error) });
    spawn.mockReturnValue(proc);

    // Act
    runOnboarding(opts, events);

    // Assert
    await waitFor(() => expect(events.onError).toHaveBeenCalledWith(error.message, error));
    expect(events.onError).toHaveBeenCalledTimes(1);
    expect(events.onComplete).not.toHaveBeenCalled();
    expect(proc.kill).toHaveBeenCalledTimes(1);
  },
);

it('cancels pending reads and ignores queued output and exit after cancellation', async () => {
  // Arrange
  const proc = child();
  const cancel = vi.fn();
  proc.stdout = new ReadableStream({ cancel });
  proc.stderr = new Blob(['late']).stream();
  spawn.mockReturnValue(proc);
  const events = callbacks();

  // Act
  const sut = runOnboarding(opts, events);
  sut?.kill();
  sut?.kill();

  // Assert
  await waitFor(() => expect(cancel).toHaveBeenCalled());
  expect(proc.kill).toHaveBeenCalledTimes(1);
  expect(events.onStderr).not.toHaveBeenCalled();
  expect(events.onComplete).not.toHaveBeenCalled();
  expect(events.onError).not.toHaveBeenCalled();
});

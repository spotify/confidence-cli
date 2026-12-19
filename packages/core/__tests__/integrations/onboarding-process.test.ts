import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, it, mock } from 'bun:test';

import { waitFor } from '@spotify-confidence/testing/async';
import { createProjectDir } from '@spotify-confidence/testing/scaffold';

const spawn = mock();
mock.module('@exec/exec.js', () => ({ spawn }));
const { runOnboarding } = await import('@integrations/claude/onboarding.js');
const { runOnboarding: runCursor } = await import('@integrations/cursor/onboarding.js');

function callbacks() {
  return {
    onStdout: mock(),
    onStderr: mock(),
    onStatus: mock(),
    onError: mock(),
    onComplete: mock(),
  };
}

function child() {
  return {
    stdin: { write: mock(), end: mock() },
    stdout: new Blob([]).stream(),
    stderr: new Blob([]).stream(),
    exited: Promise.resolve(0),
    kill: mock(),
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
  const cancel = mock();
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

import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONFIG_FILE } from '@spotify-confidence/shared-kernel';
import { readConfig, getConfigValue, setConfigValue, resetConfig } from '@spotify-confidence/core';
import { isValidKey } from '@config/config.js';
import { createConfigDir } from '@spotify-confidence/testing/scaffold';

let config: ReturnType<typeof createConfigDir>;

beforeEach(() => {
  config = createConfigDir();
});

afterEach(() => {
  config[Symbol.dispose]();
});

describe('readConfig', () => {
  it('returns an empty object when no config file exists', () => {
    expect(readConfig()).toEqual({});
  });
});

describe('setConfigValue / getConfigValue', () => {
  it('refuses to overwrite a malformed config file', () => {
    const path = join(config.path, CONFIG_FILE);
    writeFileSync(path, '{ not json');

    expect(() => setConfigValue('project', 'my-project')).toThrow(path);
    expect(readFileSync(path, 'utf-8')).toBe('{ not json');
  });

  it('persists and retrieves a value', () => {
    setConfigValue('project', 'my-project');

    expect(getConfigValue('project')).toBe('my-project');
  });

  it('writes valid JSON to the config file', () => {
    setConfigValue('environment', 'production');

    expect(config.readConfig()).toEqual({ environment: 'production' });
  });

  it('throws on an unknown key', () => {
    expect(() => setConfigValue('unknown-key', 'val')).toThrow('Unknown config key');
  });
});

describe('resetConfig', () => {
  it('keeps the telemetry choice, so a reset never turns telemetry back on', () => {
    setConfigValue('project', 'my-project');
    setConfigValue('telemetry', 'false');

    resetConfig();

    expect(readConfig()).toEqual({ telemetry: 'false' });
  });

  it('clears all stored values', () => {
    setConfigValue('project', 'my-project');
    setConfigValue('environment', 'staging');

    resetConfig();

    expect(readConfig()).toEqual({});
    expect(existsSync(join(config.path, CONFIG_FILE))).toBe(true);
  });
});

describe('isValidKey', () => {
  it('accepts a known key', () => {
    expect(isValidKey('project')).toBe(true);
  });

  it('rejects unknown keys', () => {
    expect(isValidKey('banana')).toBe(false);
  });
});

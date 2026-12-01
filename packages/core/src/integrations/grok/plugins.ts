// Grok Build has `grok plugin marketplace add`, but its argument syntax is undocumented,
// so skills are delivered as local files only (`supportsPluginCli: false`).

export function detectPlugin(_projectDir: string): Promise<boolean> {
  return Promise.resolve(false);
}

export function installPlugin(_projectDir: string): Promise<void> {
  return Promise.resolve();
}

export function updatePlugin(_projectDir: string): Promise<void> {
  return Promise.resolve();
}

export function uninstallPlugin(_projectDir: string): Promise<void> {
  return Promise.resolve();
}

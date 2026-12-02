declare module '@spotify-confidence/quickstart' {
  type StoreOptions = {
    dryRun?: boolean;
    debug?: boolean;
    dir?: string;
    goals?: string[];
    telemetry?: boolean;
  };

  function startTui(opts?: StoreOptions): Promise<void>;
}

declare module '@spotify-confidence/quickstart/launch' {
  import type { StoreOptions } from '@spotify-confidence/quickstart';

  const LAUNCH_OPTIONS: {
    readonly dir: { readonly type: 'string'; readonly describe: string; readonly normalize: true };
    readonly features: {
      readonly type: 'string';
      readonly array: true;
      readonly choices: readonly string[];
      readonly describe: string;
    };
  };

  function toTuiOptions(
    argv: Record<string, unknown>,
    defaults?: { features?: string[] },
  ): StoreOptions;
}

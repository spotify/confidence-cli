type CheckBase = {
  name: string;
  /** Optional tools never block setup. */
  optional?: boolean;
  purpose?: string;
};

export type CheckResult = CheckBase &
  ({ found: true; version?: string } | { found: false; installHint?: string });

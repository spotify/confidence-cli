import {
  authenticateWithClientCredentials,
  bootstrapAccount,
  COUNTRY_NOT_SUPPORTED,
  describeBootstrapFailure,
  DISPLAY_NAME_RULES,
  isCountrySupported,
  isValidDisplayName,
  readCredentials,
  suggestCompanyWebsite,
} from '@spotify-confidence/core';
import type { Region } from '@spotify-confidence/shared-kernel';
import { extractFlags, isJsonOutput, markFailed, print, warn } from '@output/index.js';
import { dryRunGuard } from '@utils/dry-run.js';

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function runBootstrap(argv: Record<string, unknown>): Promise<void> {
  const displayName = (argv.org as string).trim();
  const email = (argv.email as string).trim();
  const region = (argv.region as Region | undefined) ?? 'EU';
  const profile = argv.profile as string | undefined;
  const force = Boolean(argv.force);
  const companyWebsite = suggestCompanyWebsite(email);

  const problems: string[] = [];
  if (!isValidDisplayName(displayName)) problems.push(`--org: ${DISPLAY_NAME_RULES}`);
  if (!SIMPLE_EMAIL_RE.test(email)) problems.push('--email must be a valid email address');
  if (problems.length > 0) {
    markFailed(problems.join('\n'));
    return;
  }

  if (
    dryRunGuard(argv, {
      action: 'bootstrap',
      profile: profile ?? null,
      request: {
        displayName,
        email,
        region: `REGION_${region}`,
        ...(companyWebsite ? { companyWebsite } : {}),
      },
    })
  ) {
    return;
  }

  if (!force && readCredentials(profile)?.accessToken) {
    markFailed('Already logged in. Use --force to replace existing credentials.');
    return;
  }

  if (!(await isCountrySupported())) {
    markFailed(COUNTRY_NOT_SUPPORTED);
    return;
  }

  const created = await bootstrapAccount({ displayName, email, region, companyWebsite });
  if (!created.ok) {
    markFailed(describeBootstrapFailure(created));
    return;
  }

  const { account, apiClient, flagClient } = created.data;
  const claimNotice = `A claim link has been emailed to ${email}. Claim the workspace within 24 hours (including accepting the Spotify Technology Master Customer Agreement) or the account will be blocked.`;
  let auth;
  try {
    auth = await authenticateWithClientCredentials({
      clientId: apiClient.clientId,
      clientSecret: apiClient.clientSecret,
      profile,
    });
  } catch {
    markFailed(
      `Workspace created, but sign-in failed. ${claimNotice} After claiming, run \`confidence login\` instead of repeating bootstrap.`,
    );
    return;
  }
  const jsonPayload = {
    workspace: account.loginId,
    displayName: account.displayName,
    region: auth.region,
    email,
    mustClaimBy: account.mustClaimBy ?? null,
    ...(flagClient
      ? {
          flagClient: {
            name: flagClient.name,
            ...(flagClient.clientSecret ? { clientSecret: flagClient.clientSecret } : {}),
          },
        }
      : {}),
    claimNotice,
  };

  const flags = extractFlags(argv);
  print({
    data: {
      Workspace: `${account.displayName} (${account.loginId})`,
      Region: auth.region,
      Email: email,
      ...(account.mustClaimBy ? { 'Claim By': account.mustClaimBy } : {}),
      ...(flagClient ? { 'Default Client': flagClient.name } : {}),
    },
    json: jsonPayload,
    flags,
  });

  if (!isJsonOutput(flags)) {
    warn(claimNotice);
  }
}

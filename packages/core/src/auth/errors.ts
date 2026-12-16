export class AuthCancelledError extends Error {
  constructor() {
    super('Authentication cancelled');
    this.name = 'AuthCancelledError';
  }
}

/**
 * `restart`: start a new sign-in. `finish`: the code is still valid, so finishing the same
 * sign-in later can succeed.
 */
export type DeviceLoginNextStep = 'restart' | 'finish';

export class DeviceLoginError extends Error {
  constructor(
    message: string,
    readonly nextStep: DeviceLoginNextStep,
  ) {
    super(message);
    this.name = 'DeviceLoginError';
  }
}

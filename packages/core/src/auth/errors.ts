export class AuthCancelledError extends Error {
  constructor() {
    super('Authentication cancelled');
    this.name = 'AuthCancelledError';
  }
}

export class DeviceLoginError extends Error {
  constructor(
    message: string,
    /** `finish`: the same sign-in can still be finished later; `restart`: start a new one. */
    readonly nextStep: 'restart' | 'finish',
  ) {
    super(message);
    this.name = 'DeviceLoginError';
  }
}

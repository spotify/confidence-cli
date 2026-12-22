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

/** The saved session can't be renewed; the user has to log in again. */
export class SessionExpiredError extends Error {
  constructor(message = 'Session expired') {
    super(message);
    this.name = 'SessionExpiredError';
  }
}

export class MalformedTokenError extends Error {
  constructor() {
    super('Invalid JWT');
    this.name = 'MalformedTokenError';
  }
}

export function expiredDeviceLogin(): DeviceLoginError {
  return new DeviceLoginError('No device sign-in is waiting, or the code has expired.', 'restart');
}

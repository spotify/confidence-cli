import pkg from '../package.json' with { type: 'json' };

export const APP_NAME = pkg.name;
export const APP_VERSION = pkg.version;
export const BIN_NAME = Object.keys(pkg.bin)[0];

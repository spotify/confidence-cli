type DeviceAuthorization = {
  device_code: string;
  user_code: string;
  verification_uri: string;
  verification_uri_complete?: string;
  expires_in: number | string;
  interval: number | string;
};

export function deviceAuthorization(
  overrides: Partial<DeviceAuthorization> = {},
): DeviceAuthorization {
  return {
    device_code: 'test-device',
    user_code: 'TEST-CODE',
    verification_uri: 'https://auth.confidence.dev/activate',
    expires_in: 1800,
    interval: 1,
    ...overrides,
  };
}

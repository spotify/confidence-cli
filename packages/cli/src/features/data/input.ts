export function rejectSkipSqlPreview(body: Record<string, unknown>): void {
  if (body.skipSqlPreview === true) {
    throw new Error('skipSqlPreview: true is not supported: the service must validate the SQL.');
  }
}

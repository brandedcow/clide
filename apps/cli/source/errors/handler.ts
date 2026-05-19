export function handleFatalError(err: unknown): never {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`\nFatal error: ${message}\n`);
  process.exit(1);
}

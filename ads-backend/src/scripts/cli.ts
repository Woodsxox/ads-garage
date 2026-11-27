import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { type AppConfig, loadConfig } from '../config/configuration.js';
import { buildDataSourceOptions } from '../database/options.js';

/** Opens the same database the API uses, for one-off server commands. Reads `.env` like the API does. */
export async function openDataSource(): Promise<{ ds: DataSource; config: AppConfig }> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const config = loadConfig();
  const ds = new DataSource(buildDataSourceOptions(config.db));
  await ds.initialize();
  return { ds, config };
}

/** Runs a command, prints a readable error, and sets the exit code. */
export function run(main: () => Promise<void>): void {
  main().then(
    () => process.exit(0),
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    },
  );
}

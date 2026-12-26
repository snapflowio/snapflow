import { DatabaseEngine, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const DATABASE_NAME = 'db';
const APP_NAME = 'web';
const DATA_VOLUME_GIB = 10;
const WAIT_TIMEOUT_SECONDS = 600;

const snapflow = new Snapflow();

const production = snapflow.project(PROJECT_NAME).environment(ENVIRONMENT_NAME);

const db = await production.services.createDatabase(
	DATABASE_NAME,
	DatabaseEngine.Postgres,
	{ dataVolumeGiB: DATA_VOLUME_GIB }
);

const deployment = await db.deploy();
await deployment.wait({ timeout: WAIT_TIMEOUT_SECONDS });

const { internal } = await db.database.credentials();
await production.service(APP_NAME).variables.set('DATABASE_URL', internal.url);

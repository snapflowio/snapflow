import { DatabaseEngine, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const DATABASE_NAME = 'db';
const DATA_VOLUME_GIB = 20;
const DEPLOY_TIMEOUT_SECONDS = 600;

const snapflow = new Snapflow();

const environment = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME);
const db = await environment.services.createDatabase(
	DATABASE_NAME,
	DatabaseEngine.Postgres,
	{ dataVolumeGiB: DATA_VOLUME_GIB }
);

const deployment = await db.deploy();
await deployment.wait({ timeout: DEPLOY_TIMEOUT_SECONDS });

const { appName, internalPort } = await db.database.get();
console.log(`Reach it from this environment at ${appName}:${internalPort}`);

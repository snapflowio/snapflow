import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'postgres';
const DESTINATION_ID = '00000000-0000-4000-8000-000000000000';
const EVERY_NIGHT_AT_THREE = '0 3 * * *';
const TIME_ZONE = 'Europe/Berlin';
const FILES_TO_KEEP = 14;

const snapflow = new Snapflow();

const postgres = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const backup = await postgres.backups.create({
	destinationId: DESTINATION_ID,
	cronExpression: EVERY_NIGHT_AT_THREE,
	timezone: TIME_ZONE,
	keepLatestCount: FILES_TO_KEEP,
});

const run = await postgres.backup(backup.id).run();
console.log(backup.nextRunAt, run.id);

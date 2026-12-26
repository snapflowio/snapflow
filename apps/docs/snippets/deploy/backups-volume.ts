import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const DESTINATION_ID = '00000000-0000-4000-8000-000000000000';
const BACKUP_NAME = 'Nightly uploads';
const VOLUME_NAME = 'uploads';
const EVERY_NIGHT_AT_FOUR = '0 4 * * *';
const MAXIMUM_AGE_DAYS = 30;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const backup = await web.volumeBackups.create({
	destinationId: DESTINATION_ID,
	name: BACKUP_NAME,
	volumeName: VOLUME_NAME,
	cronExpression: EVERY_NIGHT_AT_FOUR,
	maximumAgeDays: MAXIMUM_AGE_DAYS,
});

console.log(backup.id, backup.nextRunAt);

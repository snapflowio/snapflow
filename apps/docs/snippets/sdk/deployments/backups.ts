import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const DATABASE_NAME = 'db';
const DESTINATION_NAME = 'offsite-backups';
const CRON_EXPRESSION = '0 2 * * *';
const KEEP_LATEST = 14;
const WAIT_TIMEOUT_SECONDS = 1800;

const snapflow = new Snapflow();

const destinations = await snapflow.destinations.list();
const destination = destinations.find(({ name }) => name === DESTINATION_NAME);
if (!destination) throw new Error(`No destination named ${DESTINATION_NAME}`);

const db = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(DATABASE_NAME);

const backup = await db.backups.create({
	destinationId: destination.id,
	cronExpression: CRON_EXPRESSION,
	keepLatestCount: KEEP_LATEST,
});

const handle = db.backup(backup.id);
const run = await handle.run();
await snapflow.deployment(run.id).wait({ timeout: WAIT_TIMEOUT_SECONDS });

const { files } = await handle.files();
const newest = files[0];
if (newest) {
	const { url } = await handle.downloadUrl({ file: newest.key });
	console.log(newest.name, newest.sizeBytes, url);
}

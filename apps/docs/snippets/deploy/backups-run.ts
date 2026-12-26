import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'postgres';
const BACKUP_ID = '00000000-0000-4000-8000-000000000000';
const RUN_TIMEOUT_SECONDS = 1800;

const snapflow = new Snapflow();

const backup = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME)
	.backup(BACKUP_ID);

const run = snapflow.deployment((await backup.run()).id);
const finished = await run.wait({ timeout: RUN_TIMEOUT_SECONDS });
console.log(finished.status);

for (const earlier of await backup.runs()) {
	console.log(earlier.createdAt, earlier.status);
}

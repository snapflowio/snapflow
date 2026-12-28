import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'postgres';
const BACKUP_ID = '00000000-0000-4000-8000-000000000000';

const snapflow = new Snapflow();

const backup = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME)
	.backup(BACKUP_ID);

const { files } = await backup.files();
const newest = files.toSorted((a, b) =>
	b.modifiedAt.localeCompare(a.modifiedAt)
)[0];

if (newest) {
	const deployment = await backup.restore({
		file: newest.key,
		replaceExisting: true,
	});
	console.log(newest.name, deployment.id);
}

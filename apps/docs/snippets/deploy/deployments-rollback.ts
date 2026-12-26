import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const { items } = await web.rollbacks.list();
const previous = items.find((rollback) => !rollback.live);

if (previous) {
	const deployment = await web.rollback(previous.id).restore();
	console.log(`Restoring version ${previous.version}`, deployment.id);
}

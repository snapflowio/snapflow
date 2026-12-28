import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const { changes } = await web.changes();
for (const { field, key, type } of changes) {
	console.log(type, field, key ?? '');
}

if (changes.some(({ requiresDeploy }) => requiresDeploy)) {
	await web.deploy();
} else if (changes.length > 0) {
	await web.reload();
}

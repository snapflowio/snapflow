import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const FILE_PATH = 'config/production.json';

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const patches = await web.patches.list();
const patch = patches.find(({ filePath }) => filePath === FILE_PATH);

if (patch) {
	await web.patch(patch.id).update({ enabled: false });
}

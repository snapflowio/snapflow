import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const PULL_REQUEST_NUMBER = 42;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const { items } = await web.previews.list();
const preview = items.find(
	({ pullRequestNumber }) => pullRequestNumber === PULL_REQUEST_NUMBER
);

if (preview) {
	await web.preview(preview.id).redeploy();
}

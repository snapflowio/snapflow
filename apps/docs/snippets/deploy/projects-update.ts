import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const NEW_PROJECT_NAME = 'storefront';
const ENVIRONMENT_NAME = 'staging';
const NEW_ENVIRONMENT_NAME = 'preview';

const snapflow = new Snapflow();

const project = snapflow.project(PROJECT_NAME);

await project.environment(ENVIRONMENT_NAME).update({
	name: NEW_ENVIRONMENT_NAME,
});
await project.update({ name: NEW_PROJECT_NAME });

import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const PROJECT_DESCRIPTION = 'Online shop';
const ENVIRONMENT_NAME = 'staging';

const snapflow = new Snapflow();

const project = await snapflow.projects.create(PROJECT_NAME, {
	description: PROJECT_DESCRIPTION,
});
const staging = await project.environments.create(ENVIRONMENT_NAME);

for (const environment of await project.environments.list()) {
	console.log(environment.name, environment.isDefault);
}

const { id, deployTarget } = await staging.get();
console.log(id, deployTarget);

await project.delete();

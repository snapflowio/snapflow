import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const PROJECT_DESCRIPTION = 'Online shop and its database';
const ENVIRONMENT_NAME = 'staging';

const snapflow = new Snapflow();

const project = await snapflow.projects.create(PROJECT_NAME, {
	description: PROJECT_DESCRIPTION,
});
const staging = await project.environments.create(ENVIRONMENT_NAME);

const environments = await project.environments.list();
console.log(environments.map(({ name }) => name));
console.log(`Created environment ${(await staging.get()).id}`);

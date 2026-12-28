import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const NEW_PROJECT_NAME = 'shop-copy';

const snapflow = new Snapflow();

const project = snapflow.project(PROJECT_NAME);
const production = project.environment(ENVIRONMENT_NAME);

const { id: sourceEnvironmentId } = await production.get();
const selectedServices = await Array.fromAsync(
	production.services.list(),
	({ id }) => ({ id })
);

const copy = await project.duplicate({
	sourceEnvironmentId,
	name: NEW_PROJECT_NAME,
	includeServices: true,
	selectedServices,
});

console.log(`Created project ${(await copy.get()).id}`);

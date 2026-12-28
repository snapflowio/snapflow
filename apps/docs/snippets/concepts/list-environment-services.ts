import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';

const snapflow = new Snapflow();

const project = snapflow.project(PROJECT_NAME);

for (const environment of await project.environments.list()) {
	console.log(environment.name, environment.serviceCount);
}

const production = project.environment(ENVIRONMENT_NAME);

for await (const service of production.services.list()) {
	console.log(service.name, service.kind, service.status);
}

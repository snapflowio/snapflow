import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'api';
const IMAGE = 'ghcr.io/acme/api:1.4.2';

const snapflow = new Snapflow();

const environment = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME);
const api = await environment.services.createApplication(SERVICE_NAME);
await api.application.saveDockerSource({ dockerImage: IMAGE });

const deployment = await api.deploy();
console.log(`Started deployment ${deployment.id}`);

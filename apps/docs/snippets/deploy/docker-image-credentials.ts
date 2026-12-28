import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'worker';
const IMAGE = 'registry.example.com/acme/worker:2.0.1';
const REGISTRY_URL = 'registry.example.com';
const REGISTRY_USERNAME = 'deploy';

const password = process.env.REGISTRY_PASSWORD;
if (!password) {
	throw new Error('Set REGISTRY_PASSWORD to the password of the registry');
}

const snapflow = new Snapflow();

const worker = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await worker.application.saveDockerSource({
	dockerImage: IMAGE,
	registryUrl: REGISTRY_URL,
	username: REGISTRY_USERNAME,
	password,
});

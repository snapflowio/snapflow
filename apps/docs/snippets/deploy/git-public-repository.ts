import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'docs';
const REPOSITORY_URL = 'https://github.com/acme/docs.git';
const BRANCH = 'main';

const snapflow = new Snapflow();

const environment = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME);
const docs = await environment.services.createApplication(SERVICE_NAME);

await docs.application.saveGitSource({ url: REPOSITORY_URL, branch: BRANCH });

const deployment = await docs.deploy();
console.log(`Started deployment ${deployment.id}`);

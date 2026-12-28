import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'storefront';
const DEPLOYMENT_ID = '00000000-0000-4000-8000-000000000000';

const snapflow = new Snapflow();

const storefront = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await storefront.application.cleanQueue();
await snapflow.deployment(DEPLOYMENT_ID).delete();
await storefront.deployments.clear();

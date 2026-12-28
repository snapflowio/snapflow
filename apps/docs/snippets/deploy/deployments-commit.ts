import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'storefront';
const COMMIT = '4f9c0d1e2b3a5968778695a4b3c2d1e0f9a8b7c6';
const TITLE = 'Hotfix for checkout';

const snapflow = new Snapflow();

const storefront = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const deployment = await storefront.deploy({ commit: COMMIT, title: TITLE });
console.log(`Started deployment ${deployment.id}`);

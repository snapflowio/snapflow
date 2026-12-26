import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const TEMPLATE_ID = 'ghost';
const SERVICE_NAME = 'blog';
const DEPLOY_TIMEOUT_SECONDS = 900;

const snapflow = new Snapflow();

const environment = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME);
const blog = await environment.services.createFromTemplate(TEMPLATE_ID, {
	name: SERVICE_NAME,
});

const deployment = await blog.deploy();
await deployment.wait({ timeout: DEPLOY_TIMEOUT_SECONDS });

for (const domain of await blog.domains.list()) {
	console.log(`https://${domain.host}`);
}

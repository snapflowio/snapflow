import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'status-page';
const DOCKERFILE = [
	'FROM nginx:1.27-alpine',
	'RUN echo "<h1>All systems normal</h1>" > /usr/share/nginx/html/index.html',
].join('\n');
const DEPLOY_TIMEOUT_SECONDS = 600;

const snapflow = new Snapflow();

const statusPage = await snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.services.createApplication(SERVICE_NAME);

await statusPage.application.saveDockerfileSource({
	dockerfileContent: DOCKERFILE,
});

const deployment = await statusPage.deploy();
await deployment.wait({ timeout: DEPLOY_TIMEOUT_SECONDS });
console.log('Deployment done');

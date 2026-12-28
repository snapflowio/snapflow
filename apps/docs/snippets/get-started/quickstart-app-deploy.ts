import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'hello-web';
const SERVICE_NAME = 'web';
const DEPLOY_TIMEOUT_SECONDS = 600;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment('production')
	.service(SERVICE_NAME);

const deployment = await web.deploy();

for await (const line of deployment.logs()) {
	console.log(line.text);
}

const finished = await deployment.wait({ timeout: DEPLOY_TIMEOUT_SECONDS });
console.log(`Deployment ${finished.status}`);

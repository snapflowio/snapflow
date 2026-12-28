import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const deployment = await web.redeploy();

const linesSoFar = await deployment.logs();
console.log(linesSoFar.length);

for await (const line of deployment.logs()) {
	console.log(`[${line.container}] ${line.text}`);
}

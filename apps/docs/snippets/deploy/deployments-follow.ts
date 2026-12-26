import { Snapflow, SnapflowDeploymentError } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const RELEASE_TITLE = 'Release 1.4.0';
const DEPLOY_TIMEOUT_SECONDS = 1800;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const deployment = await web.deploy({ title: RELEASE_TITLE });

for await (const line of deployment.logs()) {
	console.log(line.text);
}

try {
	const finished = await deployment.wait({ timeout: DEPLOY_TIMEOUT_SECONDS });
	console.log(finished.status);
} catch (error) {
	if (!(error instanceof SnapflowDeploymentError)) throw error;
	console.log(error.deployment.status, error.deployment.errorMessage);
}

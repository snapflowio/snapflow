import {
	Snapflow,
	SnapflowDeploymentError,
	SnapflowWaitTimeoutError,
} from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const WAIT_TIMEOUT_SECONDS = 600;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const deployment = await web.deploy();

try {
	const finished = await deployment.wait({ timeout: WAIT_TIMEOUT_SECONDS });
	console.log(finished.status, finished.finishedAt);
} catch (error) {
	if (error instanceof SnapflowDeploymentError) {
		console.log(error.deployment.status, error.deployment.errorMessage);
	} else if (error instanceof SnapflowWaitTimeoutError) {
		console.log(`still ${error.state}`);
	} else {
		throw error;
	}
}

import { Snapflow, SnapflowTimeoutError } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const REQUEST_TIMEOUT_SECONDS = 5;

const snapflow = new Snapflow();

try {
	const project = await snapflow
		.project(PROJECT_NAME)
		.get({ timeout: REQUEST_TIMEOUT_SECONDS });
	console.log(project.id, project.environmentCount);
} catch (error) {
	if (!(error instanceof SnapflowTimeoutError)) throw error;
	console.log(error.code);
}

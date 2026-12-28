import { Snapflow, SnapflowDeploymentError } from '@snapflow/sdk';

const SERVICE_ID = '00000000-0000-4000-8000-000000000000';
const LAST_LINES = 20;

const snapflow = new Snapflow();

const deployment = await snapflow.service(SERVICE_ID).deploy();

try {
	await deployment.wait();
	console.log('Deployed');
} catch (error) {
	if (!(error instanceof SnapflowDeploymentError)) throw error;
	console.log(error.deployment.status, error.deployment.errorMessage);
	const lines = await deployment.logs();
	for (const line of lines.slice(-LAST_LINES)) {
		console.log(line.time, line.text);
	}
}

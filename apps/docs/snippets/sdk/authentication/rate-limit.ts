import { Snapflow, SnapflowRateLimitError } from '@snapflow/sdk';

const MAX_RETRIES = 4;

const snapflow = new Snapflow({ maxRetries: MAX_RETRIES });

try {
	const page = await snapflow.projects.list();
	console.log(page.items.length);
} catch (error) {
	if (!(error instanceof SnapflowRateLimitError)) throw error;
	console.log(error.status, error.code, error.nextStep);
}

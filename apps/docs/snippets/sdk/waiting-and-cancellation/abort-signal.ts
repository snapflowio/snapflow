import { isAbortError, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const FOLLOW_MILLISECONDS = 30_000;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), FOLLOW_MILLISECONDS);

try {
	for await (const line of web.logs({}, { signal: controller.signal })) {
		console.log(line.time, line.text);
	}
} catch (error) {
	if (!isAbortError(error)) throw error;
	console.log('stopped following');
} finally {
	clearTimeout(timer);
}

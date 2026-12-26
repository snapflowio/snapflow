import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const TAIL_LINES = 100;
const SEARCH_TEXT = 'error';

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const recent = await web.logs({ tail: TAIL_LINES, search: SEARCH_TEXT });

for (const line of recent) {
	console.log(line.time, line.container, line.text);
}

import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const WWW_PATTERN = '^https?://www.(.+)';
const WITHOUT_WWW = 'https://$1';

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await web.redirects.create({
	regex: WWW_PATTERN,
	replacement: WITHOUT_WWW,
	permanent: true,
});

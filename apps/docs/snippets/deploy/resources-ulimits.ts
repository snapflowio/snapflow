import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const OPEN_FILES = 65535;
const STOP_GRACE_PERIOD_SECONDS = 30;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await web.application.update({
	ulimits: [{ name: 'nofile', soft: OPEN_FILES, hard: OPEN_FILES }],
	stopGracePeriodSeconds: STOP_GRACE_PERIOD_SECONDS,
});

await web.reload();

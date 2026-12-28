import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const APP_PORT = 3000;
const HEALTH_PATH = '/health';
const EXPECTED_STATUS = 200;
const INTERVAL_SECONDS = 30;
const TIMEOUT_SECONDS = 5;
const FAILURES_ALLOWED = 3;
const START_PERIOD_SECONDS = 60;
const START_INTERVAL_SECONDS = 2;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await web.application.update({
	healthCheck: {
		probe: {
			kind: 'http',
			port: APP_PORT,
			path: HEALTH_PATH,
			expectStatus: EXPECTED_STATUS,
		},
		intervalSeconds: INTERVAL_SECONDS,
		timeoutSeconds: TIMEOUT_SECONDS,
		retries: FAILURES_ALLOWED,
		startPeriodSeconds: START_PERIOD_SECONDS,
		startIntervalSeconds: START_INTERVAL_SECONDS,
	},
});

await web.reload();

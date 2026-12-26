import { ContainerRestartPolicyKind, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const MAXIMUM_RESTARTS = 5;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await web.application.update({
	restartPolicy: {
		kind: ContainerRestartPolicyKind.OnFailure,
		maxRetries: MAXIMUM_RESTARTS,
	},
});

await web.reload();

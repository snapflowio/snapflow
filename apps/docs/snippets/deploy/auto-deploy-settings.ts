import {
	CancelPreviousDeployments,
	Snapflow,
	TriggerType,
} from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await web.application.update({
	autoDeploy: true,
	triggerType: TriggerType.Push,
	cancelPreviousDeployments: CancelPreviousDeployments.Queued,
});

const { url } = await web.application.deployWebhook();
console.log(url);

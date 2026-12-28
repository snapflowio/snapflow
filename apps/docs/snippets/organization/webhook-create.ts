import { Snapflow, WebhookSubscribableEventType } from '@snapflow/sdk';

const ENDPOINT_URL = 'https://example.com/webhooks/snapflow';
const DESCRIPTION = 'Production deploy alerts';

const snapflow = new Snapflow();

const { endpoint, secret } = await snapflow.webhooks.create({
	url: ENDPOINT_URL,
	description: DESCRIPTION,
	eventTypes: [
		WebhookSubscribableEventType.DeploymentSucceeded,
		WebhookSubscribableEventType.DeploymentFailed,
	],
});

console.log(endpoint.id, endpoint.enabled);
console.log(secret);

import { Snapflow, WebhookSubscribableEventType } from '@snapflow/sdk';

const ENDPOINT_URL = 'https://example.com/webhooks/snapflow';
const DESCRIPTION = 'Deploy notifications';

const snapflow = new Snapflow();

const { endpoint, secret } = await snapflow.webhooks.create({
	url: ENDPOINT_URL,
	description: DESCRIPTION,
	eventTypes: [
		WebhookSubscribableEventType.DeploymentSucceeded,
		WebhookSubscribableEventType.DeploymentFailed,
	],
});
console.log(endpoint.id, secret);

const webhook = snapflow.webhook(endpoint.id);
const test = await webhook.sendTestEvent();

for (const attempt of await webhook.delivery(test.id).attempts()) {
	console.log(attempt.succeeded, attempt.responseStatus);
}

await webhook.delete();

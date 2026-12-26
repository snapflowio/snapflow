import { Snapflow, WebhookDeliveryStatus } from '@snapflow/sdk';

const ENDPOINT_ID = '00000000-0000-4000-8000-000000000000';

const snapflow = new Snapflow();
const webhook = snapflow.webhook(ENDPOINT_ID);

for await (const delivery of webhook.deliveries.list({
	status: WebhookDeliveryStatus.Failed,
})) {
	const attempts = await webhook.delivery(delivery.id).attempts();
	const [latest] = attempts;
	console.log(delivery.eventType, delivery.attempts, latest?.responseStatus);
	console.log(latest?.error ?? latest?.responseBody);
	await webhook.delivery(delivery.id).resend();
}

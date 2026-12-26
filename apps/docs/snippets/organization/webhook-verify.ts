import { createServer } from 'node:http';
import { text } from 'node:stream/consumers';
import {
	SnapflowWebhookVerificationError,
	verifyWebhook,
	type WebhookEvent,
	WebhookEventType,
} from '@snapflow/sdk';

const PORT = 8080;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const SECRET = process.env.SNAPFLOW_WEBHOOK_SECRET;

if (!SECRET) {
	throw new Error('Set SNAPFLOW_WEBHOOK_SECRET to the signing secret');
}

function handle(event: WebhookEvent): void {
	if (event.type === WebhookEventType.DeploymentFailed) {
		console.log('Deployment failed', event.data.deploymentId);
	}
}

const server = createServer(async (request, response) => {
	const body = await text(request);
	let event: WebhookEvent;
	try {
		event = await verifyWebhook(body, request.headers, SECRET);
	} catch (error) {
		if (error instanceof SnapflowWebhookVerificationError) {
			console.log(error.code, error.message);
			response.writeHead(HTTP_BAD_REQUEST).end();
			return;
		}
		throw error;
	}
	response.writeHead(HTTP_NO_CONTENT).end();
	handle(event);
});

server.listen(PORT);

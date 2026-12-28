import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const { items } = await snapflow.deployments.queue();

for (const deployment of items) {
	console.log(deployment.id, deployment.service?.name, deployment.status);
}

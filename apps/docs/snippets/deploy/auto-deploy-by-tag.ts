import { Snapflow } from '@snapflow/sdk';

const TAG = 'frontend';

const snapflow = new Snapflow();

const { deployments } = await snapflow.deployments.deployByTag({ tag: TAG });

for (const deployment of deployments) {
	console.log(deployment.id, deployment.serviceId, deployment.status);
}

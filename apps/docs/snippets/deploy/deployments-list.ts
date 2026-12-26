import { DeploymentStatus, Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const failed = snapflow.deployments.list({ status: DeploymentStatus.Error });
for await (const { id, title, createdAt } of failed) {
	console.log(createdAt, id, title);
}

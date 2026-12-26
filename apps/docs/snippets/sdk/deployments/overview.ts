import { DeploymentStatus, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';

const snapflow = new Snapflow();

const projectId = await snapflow.project(PROJECT_NAME).id();

for await (const item of snapflow.deployments.list({
	projectId,
	status: DeploymentStatus.Running,
})) {
	console.log(item.id, item.title, item.service?.name);
}

const { items: queued } = await snapflow.deployments.queue();

for (const item of queued) {
	if (item.status !== DeploymentStatus.Queued) continue;
	const cancelled = await snapflow.deployment(item.id).cancel();
	console.log(cancelled.id, cancelled.status);
}

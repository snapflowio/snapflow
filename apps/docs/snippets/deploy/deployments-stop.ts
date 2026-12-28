import { DeploymentStatus, Snapflow } from '@snapflow/sdk';

const DEPLOYMENT_ID = '00000000-0000-4000-8000-000000000000';

const snapflow = new Snapflow();

const deployment = snapflow.deployment(DEPLOYMENT_ID);
const { status } = await deployment.get();

if (status === DeploymentStatus.Queued) {
	await deployment.cancel();
} else if (status === DeploymentStatus.Running) {
	await deployment.kill();
}

import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

for await (const service of snapflow.services.list()) {
	console.log(service.projectName, service.name, service.runtimeState);
}

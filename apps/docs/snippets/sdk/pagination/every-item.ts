import { ServiceRuntimeState, Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const unhealthy = snapflow.services.list({
	runtimeStates: [ServiceRuntimeState.Unhealthy],
});

for await (const service of unhealthy) {
	console.log(service.id, service.name);
}

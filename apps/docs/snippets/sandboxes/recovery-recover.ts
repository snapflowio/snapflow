import { Snapflow, WorkloadState } from '@snapflow/sdk';

const RECOVERABLE_ONLY = 'true';

const snapflow = new Snapflow();

const errored = snapflow.sandboxes.list({
	states: [WorkloadState.Error],
	isRecoverable: RECOVERABLE_ONLY,
});

for await (const listed of errored) {
	console.log(listed.name, listed.errorReason);
	const recovered = await snapflow.sandbox(listed.id).recover();
	console.log(recovered.state, recovered.machineId);
}

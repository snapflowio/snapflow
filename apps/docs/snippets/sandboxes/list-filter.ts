import { Snapflow, WorkloadState } from '@snapflow/sdk';

const LABELS = { team: 'platform' };
const STATES = [WorkloadState.Started, WorkloadState.Stopped];

const snapflow = new Snapflow();

const sandboxes = snapflow.sandboxes.list({ labels: LABELS, states: STATES });
for await (const sandbox of sandboxes) {
	console.log(sandbox.name, sandbox.state, sandbox.lastActivityAt);
}

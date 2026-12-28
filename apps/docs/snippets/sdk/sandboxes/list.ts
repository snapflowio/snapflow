import { Snapflow } from '@snapflow/sdk';

const LABELS = { team: 'data' };

const snapflow = new Snapflow();

for await (const sandbox of snapflow.sandboxes.list({
	labels: LABELS,
	states: ['started'],
})) {
	console.log(sandbox.id, sandbox.name, sandbox.state);
}

const sandbox = snapflow.sandbox('build-runner');
const { cpu, memory, disk } = await sandbox.get();
console.log(cpu, memory, disk);

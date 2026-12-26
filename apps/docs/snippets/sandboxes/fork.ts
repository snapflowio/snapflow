import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-cache';
const FORK_NAME = 'build-cache-experiment';

const snapflow = new Snapflow();
const sandbox = snapflow.sandbox(SANDBOX_NAME);

const fork = await sandbox.fork({ name: FORK_NAME });
const { id, state } = await fork.get();
console.log(id, state);

for await (const child of sandbox.forks()) {
	console.log(child.name, child.state);
}

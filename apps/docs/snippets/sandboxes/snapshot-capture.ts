import { Snapflow, WorkloadMode } from '@snapflow/sdk';

const IMAGE = 'node:22-bookworm';
const SNAPSHOT_NAME = 'node-22-with-deps';
const SETUP_COMMAND = 'npm install --global pnpm@9';
const CREATE_TIMEOUT_SECONDS = 300;

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create(
	{ image: IMAGE, mode: WorkloadMode.Standard },
	{ timeout: CREATE_TIMEOUT_SECONDS }
);
await sandbox.process.exec(SETUP_COMMAND);
await sandbox.stop();

await sandbox.snapshot({ name: SNAPSHOT_NAME });

const snapshot = await snapflow.snapshot(SNAPSHOT_NAME).get();
console.log(snapshot.id, snapshot.state);

import { Snapflow } from '@snapflow/sdk';

const SNAPSHOT_NAME = 'python-3-12';
const IMAGE = 'python:3.12-slim-bookworm';
const RESOURCES = { cpu: 2, memory: 4, disk: 10 };
const COMMAND = 'python --version';

const snapflow = new Snapflow();

const snapshot = await snapflow.snapshots.create(
	{ name: SNAPSHOT_NAME, image: IMAGE, resources: RESOURCES },
	{ onLogs: (line) => console.log(line) }
);
console.log(snapshot.id, snapshot.state);

await using sandbox = await snapflow.sandboxes.create({
	snapshot: SNAPSHOT_NAME,
});
const { stdout } = await sandbox.process.exec(COMMAND);
console.log(stdout);

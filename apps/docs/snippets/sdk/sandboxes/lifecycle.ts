import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const SANDBOX_NAME = 'data-prep';
const SNAPSHOT_NAME = 'data-prep-base';
const STOP_GRACE_SECONDS = 10;

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({
	name: SANDBOX_NAME,
	image: IMAGE,
	mode: 'standard',
});

await sandbox.process.exec('apt-get update && apt-get install -y jq');

const stopped = await sandbox.stop({ gracePeriodSeconds: STOP_GRACE_SECONDS });
console.log(stopped.state);

const started = await sandbox.start();
console.log(started.state);

await using fork = await sandbox.fork();
console.log((await fork.get()).name);

await sandbox.stop();
const snapshotted = await sandbox.snapshot({ name: SNAPSHOT_NAME });
console.log(snapshotted.state);

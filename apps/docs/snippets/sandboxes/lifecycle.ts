import { Snapflow, WorkloadMode } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-cache';
const IMAGE = 'ubuntu:24.04';
const AUTO_STOP_MINUTES = 30;

const snapflow = new Snapflow();

const sandbox = await snapflow.sandboxes.create({
	name: SANDBOX_NAME,
	mode: WorkloadMode.Standard,
	image: IMAGE,
	autoStopInterval: AUTO_STOP_MINUTES,
});

const stopped = await sandbox.stop();
console.log(stopped.state);

const started = await snapflow.sandbox(SANDBOX_NAME).start();
console.log(started.state);

await sandbox.delete();

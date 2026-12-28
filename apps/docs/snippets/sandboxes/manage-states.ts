import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-cache';
const GRACE_PERIOD_SECONDS = 60;

const snapflow = new Snapflow();
const sandbox = snapflow.sandbox(SANDBOX_NAME);

const paused = await sandbox.pause();
console.log(paused.state);

const resumed = await sandbox.start();
console.log(resumed.state);

const stopped = await sandbox.stop({
	gracePeriodSeconds: GRACE_PERIOD_SECONDS,
});
console.log(stopped.state);

const archiving = await sandbox.archive();
console.log(archiving.state);

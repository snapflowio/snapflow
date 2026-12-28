import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-cache';
const AUTO_STOP_MINUTES = 60;
const AUTO_ARCHIVE_MINUTES = 1440;
const AUTO_DELETE_MINUTES = 43_200;

const snapflow = new Snapflow();
const sandbox = snapflow.sandbox(SANDBOX_NAME);

await sandbox.setAutoStopInterval(AUTO_STOP_MINUTES);
await sandbox.setAutoArchiveInterval(AUTO_ARCHIVE_MINUTES);
await sandbox.setAutoDeleteInterval(AUTO_DELETE_MINUTES);

const { autoStopInterval, autoArchiveInterval, autoDeleteInterval } =
	await sandbox.get();
console.log(autoStopInterval, autoArchiveInterval, autoDeleteInterval);

import { setTimeout as sleep } from 'node:timers/promises';
import { BackupState, Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-cache';
const POLL_INTERVAL_MILLISECONDS = 5000;
const SETTLED_STATES: ReadonlySet<string> = new Set([
	BackupState.Completed,
	BackupState.Error,
]);

const snapflow = new Snapflow();
const sandbox = snapflow.sandbox(SANDBOX_NAME);

let info = await sandbox.backup();
while (!SETTLED_STATES.has(info.backupState ?? BackupState.None)) {
	await sleep(POLL_INTERVAL_MILLISECONDS);
	info = await sandbox.get();
}
console.log(info.backupState, info.backupCreatedAt, info.backupErrorReason);

import { setTimeout as sleep } from 'node:timers/promises';

import { BackupState, Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-cache';
const MAX_HOURLY_PRICE_MICRO_USD = '250000';
const POLL_INTERVAL_MILLISECONDS = 5000;

const snapflow = new Snapflow();
const sandbox = snapflow.sandbox(SANDBOX_NAME);

await sandbox.stop();

let info = await sandbox.get();
while (info.backupState !== BackupState.Completed) {
	if (info.backupState === BackupState.Error) {
		throw new Error(info.backupErrorReason ?? 'The backup failed');
	}
	await sleep(POLL_INTERVAL_MILLISECONDS);
	info = await sandbox.get();
}

const moved = await sandbox.move({
	maxHourlyPriceMicroUsd: MAX_HOURLY_PRICE_MICRO_USD,
});
console.log(moved.machineId, moved.state);

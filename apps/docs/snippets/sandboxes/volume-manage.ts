import { setTimeout as sleep } from 'node:timers/promises';
import { Snapflow, VolumeState } from '@snapflow/sdk';

const VOLUME_NAME = 'workspace-data';
const NEW_SIZE_GIB = 20;
const POLL_INTERVAL_MILLISECONDS = 1000;

const snapflow = new Snapflow();

const volume = snapflow.volume(VOLUME_NAME);

const grown = await volume.update({ targetSizeGiB: NEW_SIZE_GIB });
console.log(grown.sizeGiB, grown.targetSizeGiB);

let info = await volume.get();
while (info.state !== VolumeState.Ready) {
	await sleep(POLL_INTERVAL_MILLISECONDS);
	info = await volume.get();
}
console.log(info.sizeGiB, info.backupState, info.lastBackupAt);

for await (const listed of snapflow.volumes.list()) {
	console.log(listed.name, listed.state, listed.sizeGiB);
}

await volume.delete();

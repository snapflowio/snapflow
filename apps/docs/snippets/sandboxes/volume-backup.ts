import { Snapflow } from '@snapflow/sdk';

const VOLUME_NAME = 'workspace-data';

const snapflow = new Snapflow();
const volume = snapflow.volume(VOLUME_NAME);

const updated = await volume.update({ backupEnabled: true });
console.log(updated.backupEnabled, updated.lastBackupAt);

if (updated.lastBackupAt) {
	const restoring = await volume.restore();
	console.log(restoring.state);
}

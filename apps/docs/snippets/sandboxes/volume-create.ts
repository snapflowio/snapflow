import { Snapflow } from '@snapflow/sdk';

const VOLUME_NAME = 'workspace-data';
const SIZE_GIB = 10;

const snapflow = new Snapflow();

const volume = await snapflow.volumes.create({
	name: VOLUME_NAME,
	sizeGiB: SIZE_GIB,
	backupEnabled: true,
});
console.log(volume.id, volume.state, volume.sizeGiB);

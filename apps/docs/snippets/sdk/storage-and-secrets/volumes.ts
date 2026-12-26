import { Snapflow } from '@snapflow/sdk';

const VOLUME_NAME = 'model-cache';
const VOLUME_SIZE_GIB = 20;
const MOUNT_PATH = '/data';
const IMAGE = 'ubuntu:24.04';

const snapflow = new Snapflow();

const volume = await snapflow.volumes.create({
	name: VOLUME_NAME,
	sizeGiB: VOLUME_SIZE_GIB,
	backupEnabled: true,
});
console.log(volume.id, volume.state);

{
	await using sandbox = await snapflow.sandboxes.create({
		image: IMAGE,
		volumes: [{ volumeId: VOLUME_NAME, mountPath: MOUNT_PATH }],
	});
	await sandbox.process.exec(`echo ready > ${MOUNT_PATH}/status`);
}

for await (const item of snapflow.volumes.list()) {
	console.log(item.name, item.state);
}

await snapflow.volume(VOLUME_NAME).delete();

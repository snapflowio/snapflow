import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const VOLUME_NAME = 'workspace-data';
const MOUNT_PATH = '/data';
const FILE_PATH = `${MOUNT_PATH}/notes.txt`;

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({
	image: IMAGE,
	volumes: [{ volumeId: VOLUME_NAME, mountPath: MOUNT_PATH }],
});
await sandbox.process.exec(`echo "kept after the sandbox" >> ${FILE_PATH}`);

const { stdout } = await sandbox.process.exec(`cat ${FILE_PATH}`);
console.log(stdout);

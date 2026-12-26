import { Image, Snapflow } from '@snapflow/sdk';

const SNAPSHOT_NAME = 'shop-worker';
const DOCKERFILE_PATH = './worker/Dockerfile';
const CPU_CORES = 2;
const MEMORY_GIB = 4;
const DISK_GIB = 20;

const snapflow = new Snapflow();

const image = Image.fromDockerfile(DOCKERFILE_PATH);
console.log(image.dockerfile, image.contextList.length);

const snapshot = await snapflow.snapshots.create({
	name: SNAPSHOT_NAME,
	image,
	resources: { cpu: CPU_CORES, memory: MEMORY_GIB, disk: DISK_GIB },
});
console.log(snapshot.state);

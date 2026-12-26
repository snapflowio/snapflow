import { ServiceMountType, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const VOLUME_NAME = 'uploads';
const MOUNT_PATH = '/app/uploads';

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await web.storage.mounts.create({
	type: ServiceMountType.Volume,
	volumeName: VOLUME_NAME,
	mountPath: MOUNT_PATH,
});

await web.reload();

import { ServiceMountType, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const FILE_PATH = 'config/app.toml';
const MOUNT_PATH = '/app/config/app.toml';
const CONTENT = ['[server]', 'port = 3000', ''].join('\n');

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await web.storage.mounts.create({
	type: ServiceMountType.File,
	filePath: FILE_PATH,
	content: CONTENT,
	mountPath: MOUNT_PATH,
});

await web.reload();

import { CpuClass, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const VCPUS = 2;
const MEMORY_GIB = 4;
const DISK_GIB = 20;
const REPLICAS = 2;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await web.application.update({
	cpu: VCPUS,
	cpuClass: CpuClass.Dedicated,
	memoryGiB: MEMORY_GIB,
	diskGiB: DISK_GIB,
	replicas: REPLICAS,
});

await web.reload();

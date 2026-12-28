import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const SANDBOX_NAME = 'build-runner';
const CPU_CORES = 2;
const MEMORY_GIB = 4;
const DISK_GIB = 10;

const snapflow = new Snapflow();

const quote = await snapflow.sandboxes.quote({
	resources: { cpu: CPU_CORES, memory: MEMORY_GIB, disk: DISK_GIB },
});
console.log(quote.available, quote.hourlyPriceMicroUsd);

await using sandbox = await snapflow.sandboxes.create({
	name: SANDBOX_NAME,
	image: IMAGE,
	resources: { cpu: CPU_CORES, memory: MEMORY_GIB, disk: DISK_GIB },
});

const { id, state } = await sandbox.get();
console.log(id, state);

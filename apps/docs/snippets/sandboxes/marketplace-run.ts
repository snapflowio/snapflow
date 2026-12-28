import { Snapflow } from '@snapflow/sdk';

const MACHINE_ID = '0f6c2a8e-5d1b-4c3a-9e7f-2b8d4a6c1e90';
const IMAGE = 'ubuntu:24.04';
const RESOURCES = { cpu: 4, memory: 8, disk: 40 };

const snapflow = new Snapflow();

const detail = await snapflow.listing(MACHINE_ID).get({
	cpu: RESOURCES.cpu,
	memoryGiB: RESOURCES.memory,
	diskGiB: RESOURCES.disk,
});
if (!detail.available || !detail.priceCardId) {
	throw new Error('This machine cannot take the sandbox now');
}

await using sandbox = await snapflow.sandboxes.create({
	image: IMAGE,
	resources: RESOURCES,
	placement: {
		machineId: MACHINE_ID,
		expectedPriceCardId: detail.priceCardId,
	},
});
console.log(await sandbox.id());

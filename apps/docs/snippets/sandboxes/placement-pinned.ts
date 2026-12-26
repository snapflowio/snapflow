import {
	MachineBrowseSort,
	Snapflow,
	SnapflowPriceChangedError,
	WhenMachineUnavailable,
	WorkloadMode,
} from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const RESOURCES = { cpu: 4, memory: 8, disk: 40 };
const SANDBOX_NAME = 'build-cache';

const snapflow = new Snapflow();

const listings = snapflow.listings.list({
	cpu: RESOURCES.cpu,
	memoryGiB: RESOURCES.memory,
	diskGiB: RESOURCES.disk,
	sort: MachineBrowseSort.Price,
});
let machineId: string | undefined;
for await (const listing of listings) {
	machineId = listing.machineId;
	break;
}
if (!machineId) {
	throw new Error('No machine has room for this size');
}

const quote = await snapflow.sandboxes.quote({
	placement: { machineId },
	resources: RESOURCES,
});
console.log(quote.hourlyPriceMicroUsd, quote.priceCardId);

try {
	await snapflow.sandboxes.create({
		name: SANDBOX_NAME,
		image: IMAGE,
		mode: WorkloadMode.Standard,
		resources: RESOURCES,
		placement: { machineId, expectedPriceCardId: quote.priceCardId },
	});
} catch (error) {
	if (!(error instanceof SnapflowPriceChangedError)) throw error;
	console.log('New price:', error.quote?.hourlyPriceMicroUsd);
	throw error;
}

const sandbox = snapflow.sandbox(SANDBOX_NAME);
await sandbox.stop();
await sandbox.start({ whenMachineUnavailable: WhenMachineUnavailable.Move });

await sandbox.delete();

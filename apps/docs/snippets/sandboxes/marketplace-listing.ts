import { Snapflow } from '@snapflow/sdk';

const MACHINE_ID = '0f6c2a8e-5d1b-4c3a-9e7f-2b8d4a6c1e90';
const CPU_CORES = 4;
const MEMORY_GIB = 8;
const DISK_GIB = 40;

const snapflow = new Snapflow();
const listing = snapflow.listing(MACHINE_ID);

const detail = await listing.get({
	cpu: CPU_CORES,
	memoryGiB: MEMORY_GIB,
	diskGiB: DISK_GIB,
});
console.log(detail.hourlyPriceMicroUsd, detail.stoppedHourlyPriceMicroUsd);
console.log(
	detail.wholeMachineHourlyPriceMicroUsd,
	detail.reliabilityBasisPoints
);
console.log(detail.uptimeBasisPoints, detail.latestBenchmark);
console.log(detail.cpuSingleThreadScore, detail.diskRandomReadIops);

const host = await listing.host();
console.log(host.displayName);

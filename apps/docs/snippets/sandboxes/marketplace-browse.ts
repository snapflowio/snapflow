import {
	MachineBrowseSort,
	MachineCategory,
	MachineTier,
	Snapflow,
} from '@snapflow/sdk';

const CPU_CORES = 4;
const MEMORY_GIB = 8;
const DISK_GIB = 40;
const LOCATIONS = ['europe'];
const MAX_HOURLY_PRICE_MICRO_USD = '250000';
const MINIMUM_RELIABILITY_BASIS_POINTS = 9500;

const snapflow = new Snapflow();

const page = await snapflow.listings.list({
	cpu: CPU_CORES,
	memoryGiB: MEMORY_GIB,
	diskGiB: DISK_GIB,
	category: MachineCategory.General,
	locations: LOCATIONS,
	minimumTier: MachineTier.Verified,
	maxHourlyPriceMicroUsd: MAX_HOURLY_PRICE_MICRO_USD,
	minimumReliabilityBasisPoints: MINIMUM_RELIABILITY_BASIS_POINTS,
	sort: MachineBrowseSort.Value,
});

for (const listing of page.items) {
	console.log(
		listing.machineId,
		listing.hostName,
		listing.tier,
		listing.hourlyPriceMicroUsd
	);
}

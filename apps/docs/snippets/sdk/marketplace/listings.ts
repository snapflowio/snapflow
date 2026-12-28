import { Snapflow } from '@snapflow/sdk';

const CPU_CORES = 4;
const MEMORY_GIB = 8;
const DISK_GIB = 40;
const LOCATIONS = ['europe'];
const MAX_HOURLY_PRICE_MICRO_USD = '250000';

const snapflow = new Snapflow();

const firstPage = await snapflow.listings.list({
	cpu: CPU_CORES,
	memoryGiB: MEMORY_GIB,
	diskGiB: DISK_GIB,
	locations: LOCATIONS,
	maxHourlyPriceMicroUsd: MAX_HOURLY_PRICE_MICRO_USD,
});

for (const listing of firstPage.items) {
	console.log(listing.machineId, listing.tier, listing.hourlyPriceMicroUsd);
}

const [cheapest] = firstPage.items;
if (cheapest) {
	const listing = snapflow.listing(cheapest.machineId);
	const host = await listing.host();
	console.log(host.displayName);
}

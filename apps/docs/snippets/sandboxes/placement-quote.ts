import { CpuClass, MachineTier, Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const RESOURCES = { cpu: 2, cpuClass: CpuClass.Dedicated, memory: 4, disk: 20 };
const MAX_HOURLY_PRICE_MICRO_USD = '200000';
const PLACEMENT = {
	minimumTier: MachineTier.Community,
	maxHourlyPriceMicroUsd: MAX_HOURLY_PRICE_MICRO_USD,
};

const snapflow = new Snapflow();

const quote = await snapflow.sandboxes.quote({
	placement: PLACEMENT,
	resources: RESOURCES,
});
console.log(quote.available, quote.eligibleMachineCount);
console.log(quote.hourlyPriceMicroUsd, quote.stoppedHourlyPriceMicroUsd);
console.log(quote.minimumFundingMicroUsd);

if (quote.available) {
	await using sandbox = await snapflow.sandboxes.create({
		image: IMAGE,
		placement: PLACEMENT,
		resources: RESOURCES,
	});
	console.log(await sandbox.pricing());
}

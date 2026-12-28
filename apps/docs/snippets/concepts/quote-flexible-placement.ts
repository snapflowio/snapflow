import {
	Continent,
	MachineCategory,
	MachineTier,
	Snapflow,
} from '@snapflow/sdk';

const COUNTRY = 'DE';
const MAX_HOURLY_PRICE_MICRO_USD = '250000';
const RESOURCES = { cpu: 2, memory: 4, disk: 20 };

const snapflow = new Snapflow();

const quote = await snapflow.sandboxes.quote({
	placement: {
		category: MachineCategory.General,
		locations: [COUNTRY, Continent.Europe],
		minimumTier: MachineTier.Verified,
		maxHourlyPriceMicroUsd: MAX_HOURLY_PRICE_MICRO_USD,
	},
	resources: RESOURCES,
});

console.log(quote.available, quote.eligibleMachineCount);
console.log(quote.hourlyPriceMicroUsd, quote.monthlyPriceMicroUsd);

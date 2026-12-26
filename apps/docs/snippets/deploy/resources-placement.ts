import { DeployTarget, MachineTier, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const LOCATIONS = ['DE', 'europe'];
const MAX_HOURLY_PRICE_MICRO_USD = '250000';

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await web.application.update({
	deployTargetOverride: DeployTarget.Auto,
	placementOverride: {
		locations: LOCATIONS,
		minimumTier: MachineTier.Verified,
		maxHourlyPriceMicroUsd: MAX_HOURLY_PRICE_MICRO_USD,
	},
});

const deployment = await web.deploy();
console.log(deployment.id);

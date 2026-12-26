import {
	Snapflow,
	SnapflowError,
	SnapflowMachineUnavailableError,
	SnapflowPriceAboveMaximumError,
	SnapflowPriceChangedError,
} from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const MACHINE_ID = '00000000-0000-4000-8000-000000000000';

const snapflow = new Snapflow();

try {
	await using sandbox = await snapflow.sandboxes.create({
		image: IMAGE,
		placement: { machineId: MACHINE_ID },
	});
	console.log(await sandbox.id());
} catch (error) {
	if (error instanceof SnapflowMachineUnavailableError) {
		console.log(error.reason);
		for (const alternative of error.alternatives) {
			console.log(alternative.machineId, alternative.hourlyPriceMicroUsd);
		}
	} else if (error instanceof SnapflowPriceChangedError) {
		console.log(error.quote?.priceCardId, error.quote?.hourlyPriceMicroUsd);
	} else if (error instanceof SnapflowPriceAboveMaximumError) {
		console.log(error.hourlyPriceMicroUsd, error.maxHourlyPriceMicroUsd);
	} else if (error instanceof SnapflowError) {
		console.log(error.name, error.status, error.code);
		console.log(error.nextStep);
	} else {
		throw error;
	}
}

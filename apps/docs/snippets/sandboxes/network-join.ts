import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-cache';
const ENVIRONMENT_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

const snapflow = new Snapflow();
const sandbox = snapflow.sandbox(SANDBOX_NAME);

await sandbox.setEnvironment({
	environmentId: ENVIRONMENT_ID,
	joinEnvironmentNetwork: true,
});

const { environmentNetworkConnected } = await sandbox.get();
console.log(environmentNetworkConnected);

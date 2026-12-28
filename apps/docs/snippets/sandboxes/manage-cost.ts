import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-cache';

const snapflow = new Snapflow();
const sandbox = snapflow.sandbox(SANDBOX_NAME);

const price = await sandbox.pricing();
console.log(price.hourlyPriceMicroUsd, price.stoppedHourlyPriceMicroUsd);

const usage = await sandbox.usage();
console.log(usage.totalMicroUsd);

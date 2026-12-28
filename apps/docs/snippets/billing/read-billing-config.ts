import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const config = await snapflow.billing.config();

console.log('storage per GiB-month', config.storageMicroUsdPerGibMonth);
console.log('minimum deposit', config.minimumDepositMicroUsd);

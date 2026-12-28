import { Snapflow } from '@snapflow/sdk';

const API_KEY_ID = '00000000-0000-4000-8000-000000000000';

const snapflow = new Snapflow();

const budget = await snapflow.apiKey(API_KEY_ID).budget();

console.log(budget.computeSpendMicroUsd, budget.computeSpendLimitMicroUsd);
console.log(budget.runningSandboxes, budget.maxConcurrentSandboxes);
console.log(budget.exhausted);

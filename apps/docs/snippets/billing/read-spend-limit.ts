import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const budget = await snapflow.billing.budget();

console.log(budget.monthlyLimitMicroUsd ?? 'no limit', budget.mode);
console.log('warn at basis points', budget.warningThresholdBasisPoints);

const { month } = await snapflow.billing.overview();

console.log('spent this month', month.actualMicroUsd);
console.log('forecast', month.forecastMicroUsd);

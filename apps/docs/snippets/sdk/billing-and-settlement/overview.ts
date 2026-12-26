import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const { funding, admissionBlockers } = await snapflow.billing.overview();
console.log(funding.spendableMicroUsd, funding.state, admissionBlockers);

for (const { month, open } of await snapflow.billing.statements.list()) {
	console.log(month, open ? 'open' : 'closed');
}

for await (const line of snapflow.billing.usage()) {
	console.log(line.resourceSku, line.effectiveMicroUsd);
}

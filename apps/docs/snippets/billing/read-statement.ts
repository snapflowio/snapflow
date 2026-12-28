import { Snapflow } from '@snapflow/sdk';

const MONTH = '2026-11';

const snapflow = new Snapflow();

for (const statement of await snapflow.billing.statements.list()) {
	console.log(statement.month, statement.open ? 'in progress' : 'closed');
}

const { customer } = await snapflow.billing.statement(MONTH).get();

console.log('usage', customer.usageMicroUsd);
console.log('Snapflow storage', customer.storageMicroUsd);
console.log('refunds', customer.refundsMicroUsd);

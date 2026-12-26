import { Snapflow } from '@snapflow/sdk';

const PAGE_SIZE = 50;

const snapflow = new Snapflow();

const withdrawals = snapflow.settlement.hostWithdrawals({ limit: PAGE_SIZE });
for await (const withdrawal of withdrawals) {
	console.log(
		withdrawal.at,
		withdrawal.source,
		withdrawal.amountMicroUsd,
		withdrawal.transactionHash
	);
}

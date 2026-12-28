import { Snapflow } from '@snapflow/sdk';

const TRANSACTION_HASH =
	'0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060';

const snapflow = new Snapflow();

const deposit = await snapflow.settlement.deposit(TRANSACTION_HASH).status();

console.log(deposit.status, deposit.amountMicroUsd);

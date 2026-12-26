import { Snapflow } from '@snapflow/sdk';

const TRANSACTION_HASH =
	'0x5f2c6a1e9d3b4c7a8e0f1d2c3b4a5968778695a4b3c2d1e0f9e8d7c6b5a49382';

const snapflow = new Snapflow();

const deposit = await snapflow.settlement.deposit(TRANSACTION_HASH).status();

console.log(deposit.status, deposit.amountMicroUsd, deposit.blockNumber);

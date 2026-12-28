import { EscrowEventKind, SettlementParty, Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const page = await snapflow.settlement.events({
	role: SettlementParty.Customer,
	kind: [
		EscrowEventKind.Deposited,
		EscrowEventKind.AutoTopUpExecuted,
		EscrowEventKind.WithdrawalRequested,
		EscrowEventKind.Withdrawn,
		EscrowEventKind.Claimed,
	],
});

for (const event of page.items) {
	console.log(event.blockTimestamp, event.kind, event.transactionHash);
}

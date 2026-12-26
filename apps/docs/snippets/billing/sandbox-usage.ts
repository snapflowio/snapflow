import { Snapflow } from '@snapflow/sdk';

const FROM = '2026-11-01T00:00:00.000Z';
const TO = '2026-12-01T00:00:00.000Z';

const snapflow = new Snapflow();

const usage = snapflow.billing.sandboxUsage({
	from: FROM,
	to: TO,
	sort: 'total',
});

for await (const sandbox of usage) {
	console.log(
		sandbox.sandboxName ?? sandbox.sandboxId,
		sandbox.totalMicroUsd,
		sandbox.lineCount
	);
}

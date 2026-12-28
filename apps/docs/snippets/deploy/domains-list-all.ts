import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

for await (const {
	host,
	enabled,
	verificationState,
} of snapflow.domains.list()) {
	console.log(host, enabled, verificationState);
}

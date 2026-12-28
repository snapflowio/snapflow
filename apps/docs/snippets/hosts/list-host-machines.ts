import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

for await (const machine of snapflow.host.machines.list()) {
	console.log(
		machine.name,
		machine.listing.visibility,
		machine.offered,
		machine.tier
	);
}

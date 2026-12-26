import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const profile = await snapflow.host.profile.get();
console.log(profile.displayName);

for await (const machine of snapflow.host.machines.list()) {
	console.log(machine.machineId, machine.tier, machine.offered);
}

for (const demand of await snapflow.host.demand()) {
	console.log(demand.priceClass, demand.continent, demand.requests);
}

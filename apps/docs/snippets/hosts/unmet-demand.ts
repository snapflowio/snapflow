import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

for (const demand of await snapflow.host.demand()) {
	console.log(demand.priceClass, demand.continent, demand.requests);
}

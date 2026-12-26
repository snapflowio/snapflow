import { Snapflow } from '@snapflow/sdk';

const DISPLAY_NAME = 'Northwind Compute';
const DESCRIPTION = 'Ryzen and RTX 4090 machines in Frankfurt.';

const snapflow = new Snapflow();

const profile = await snapflow.host.profile.update({
	displayName: DISPLAY_NAME,
	description: DESCRIPTION,
});
console.log(profile.displayName);

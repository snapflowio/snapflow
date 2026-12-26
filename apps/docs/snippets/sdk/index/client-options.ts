import { Snapflow } from '@snapflow/sdk';

const REQUEST_TIMEOUT_SECONDS = 120;
const MAX_RETRIES = 4;

const snapflow = new Snapflow({
	timeout: REQUEST_TIMEOUT_SECONDS,
	maxRetries: MAX_RETRIES,
});

const { email } = await snapflow.users.me();
console.log(email);

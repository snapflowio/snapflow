import { Snapflow } from '@snapflow/sdk';

const SERVICE_ID = '00000000-0000-4000-8000-000000000000';
const DOMAIN_ID = '00000000-0000-4000-8000-000000000001';

const snapflow = new Snapflow();

const { isValid, error, domain } = await snapflow
	.service(SERVICE_ID)
	.domain(DOMAIN_ID)
	.validate();

console.log(isValid, domain.verificationState, error);

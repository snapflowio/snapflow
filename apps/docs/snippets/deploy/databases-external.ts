import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const DATABASE_NAME = 'db';
const PREFERRED_PORT = 15432;

const snapflow = new Snapflow();

const db = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(DATABASE_NAME);

const { externalPort } = await db.database.saveExternalPort({
	externalPort: PREFERRED_PORT,
});
console.log(`Public port ${externalPort} is open`);

const { external } = await db.database.credentials();
console.log(external?.url ?? 'The public port is not routed yet');

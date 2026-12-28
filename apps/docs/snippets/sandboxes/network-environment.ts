import { Snapflow, WorkloadMode } from '@snapflow/sdk';

const ENVIRONMENT_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const DATABASE_HOST = 'shop-db-x8k2pq';
const DATABASE_PORT = 5432;
const COMMAND = `python3 -c "import socket; socket.create_connection(('${DATABASE_HOST}', ${DATABASE_PORT}), 5); print('connected')"`;

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({
	mode: WorkloadMode.Standard,
	environmentId: ENVIRONMENT_ID,
	joinEnvironmentNetwork: true,
});

const { stdout } = await sandbox.process.exec(COMMAND);
console.log(stdout);

const info = await sandbox.get();
console.log(info.joinEnvironmentNetwork, info.environmentNetworkConnected);

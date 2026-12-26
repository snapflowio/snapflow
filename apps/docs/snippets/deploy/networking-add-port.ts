import { ServicePortProtocol, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'games';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'minecraft';
const SERVER_PORT = 25565;

const snapflow = new Snapflow();

const minecraft = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const port = await minecraft.ports.create({
	targetPort: SERVER_PORT,
	protocol: ServicePortProtocol.Tcp,
});

console.log(port.publishedPort, port.targetPort, port.protocol);

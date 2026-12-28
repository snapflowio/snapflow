import { ServicePortProtocol, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'game-server';
const TARGET_PORT = 25565;
const REDIRECT_REGEX = '^https://www\\.example\\.com/(.*)';
const REDIRECT_TARGET = 'https://example.com/$1';

const snapflow = new Snapflow();

const server = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const port = await server.ports.create({
	targetPort: TARGET_PORT,
	protocol: ServicePortProtocol.Tcp,
});
console.log(port.publishedPort);

const redirect = await server.redirects.create({
	regex: REDIRECT_REGEX,
	replacement: REDIRECT_TARGET,
	permanent: true,
});

for (const container of (await server.containers.list()).containers) {
	console.log(container.name, container.state);
}

await server.redirect(redirect.id).delete();
await server.port(port.id).delete();

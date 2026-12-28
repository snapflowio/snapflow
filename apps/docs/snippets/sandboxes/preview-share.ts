import { Snapflow, WorkloadMode } from '@snapflow/sdk';

const IMAGE = 'python:3.12-slim';
const PORT = 8000;
const SERVER_COMMAND = `python3 -u -m http.server ${PORT}`;
const READY_TEXT = 'Serving HTTP';
const SESSION_LIFETIME_SECONDS = 2 * 60 * 60;

const snapflow = new Snapflow();

const sandbox = await snapflow.sandboxes.create({
	mode: WorkloadMode.Standard,
	image: IMAGE,
});
const { id } = await sandbox.get();

const server = await sandbox.process.spawn(SERVER_COMMAND, { cwd: '/tmp' });
for await (const { data } of server.logs()) {
	if (data.includes(READY_TEXT)) break;
}

const { url, token, expiresAt, sessionExpiresAt } = await sandbox
	.preview(PORT)
	.share({ sessionLifetimeSeconds: SESSION_LIFETIME_SECONDS });

console.log(`sandbox ${id}`);
console.log(`open before ${expiresAt}: ${url}`);
console.log(`token ${token}, session idle expiry ${sessionExpiresAt}`);

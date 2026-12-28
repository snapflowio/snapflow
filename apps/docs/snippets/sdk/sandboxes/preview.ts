import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'python:3.13-slim';
const PORT = 8000;
const SESSION_LIFETIME_SECONDS = 3600;

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

await using server = await sandbox.process.spawn(
	`python -m http.server ${PORT}`
);

console.log(server.id);

const preview = sandbox.preview(PORT);
const { url, token, expiresAt } = await preview.share({
	sessionLifetimeSeconds: SESSION_LIFETIME_SECONDS,
});
console.log(url, expiresAt);

await preview.revoke(token);

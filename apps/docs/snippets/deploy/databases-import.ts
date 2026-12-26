import { readFile } from 'node:fs/promises';
import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const DATABASE_NAME = 'db';
const DUMP_PATH = 'shop.dump';
const IMPORT_TIMEOUT_SECONDS = 1800;

const snapflow = new Snapflow();

const db = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(DATABASE_NAME);

const dump = await readFile(DUMP_PATH);
const upload = await db.database.imports.create({ sizeBytes: dump.byteLength });

const response = await fetch(upload.url, {
	method: 'PUT',
	headers: { 'Content-Type': upload.contentType },
	body: dump,
});
if (!response.ok) {
	throw new Error(`The upload failed with HTTP status ${response.status}`);
}

const started = await db.database.import(upload.importId).start({});
await snapflow.deployment(started.id).wait({ timeout: IMPORT_TIMEOUT_SECONDS });
console.log('The dump is loaded');

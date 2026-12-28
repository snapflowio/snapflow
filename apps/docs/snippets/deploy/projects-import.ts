import { readFile } from 'node:fs/promises';
import { Snapflow } from '@snapflow/sdk';

const FILE_PATH = 'shop.snapflow';
const PASSPHRASE = process.env.PROJECT_PASSPHRASE;

if (!PASSPHRASE) throw new Error('Set PROJECT_PASSPHRASE');

const snapflow = new Snapflow();

const file = await readFile(FILE_PATH, 'utf8');
const request = { file, passphrase: PASSPHRASE };

const preview = await snapflow.projects.previewImport(request);
for (const { name, services } of preview.environments) {
	console.log(
		name,
		services.map((service) => service.name)
	);
}

const { projectName, warnings } = await snapflow.projects.import(request);
console.log(`Imported ${projectName}`);
for (const warning of warnings) {
	console.log(`Check: ${warning}`);
}

import { writeFile } from 'node:fs/promises';
import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const PASSPHRASE = process.env.PROJECT_PASSPHRASE;

if (!PASSPHRASE) throw new Error('Set PROJECT_PASSPHRASE');

const snapflow = new Snapflow();

const { fileName, content } = await snapflow
	.project(PROJECT_NAME)
	.export({ passphrase: PASSPHRASE });

await writeFile(fileName, content);
console.log(`Saved ${fileName}`);

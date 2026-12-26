import { readFile } from 'node:fs/promises';
import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const PAGE_PATH = 'maintenance.html';

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const html = await readFile(PAGE_PATH, 'utf8');
await web.saveMaintenance({ enabled: true, html });

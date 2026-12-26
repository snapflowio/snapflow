import { writeFile } from 'node:fs/promises';
import { Snapflow } from '@snapflow/sdk';

const FROM = '2026-11-01T00:00:00.000Z';
const TO = '2026-12-01T00:00:00.000Z';
const OUTPUT_FILE = './usage-2026-11.csv';

const snapflow = new Snapflow();

const csv = await snapflow.billing.exportUsage({
	format: 'csv',
	from: FROM,
	to: TO,
});

await writeFile(OUTPUT_FILE, csv);

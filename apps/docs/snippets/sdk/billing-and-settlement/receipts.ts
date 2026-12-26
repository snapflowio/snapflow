import { writeFile } from 'node:fs/promises';
import { Snapflow } from '@snapflow/sdk';

const MONTH = '2026-11';
const OUTPUT_FILE = './receipt-2026-11.csv';

const snapflow = new Snapflow();

const receipt = await snapflow.billing.receipts.create({ month: MONTH });
const csv = await snapflow.billing.receipt(receipt.id).download('csv');
await writeFile(OUTPUT_FILE, String(csv));

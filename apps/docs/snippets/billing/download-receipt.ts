import { writeFile } from 'node:fs/promises';
import { Snapflow } from '@snapflow/sdk';

const MONTH = '2026-11';
const OUTPUT_FILE = './receipt-2026-11.pdf';

const snapflow = new Snapflow();

const receipt = await snapflow.billing.receipts.create({ month: MONTH });
const pdf = await snapflow.billing.receipt(receipt.id).download('pdf');

await writeFile(OUTPUT_FILE, Buffer.from(await pdf.arrayBuffer()));
console.log(receipt.number, receipt.totalMicroUsd);

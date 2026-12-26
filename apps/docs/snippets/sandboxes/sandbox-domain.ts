import { Snapflow } from '@snapflow/sdk';

const SANDBOX_ID = '<sandbox ID>';
const HOST = 'demo.example.com';
const PORT = 8000;

const snapflow = new Snapflow();

const domain = await snapflow.sandbox(SANDBOX_ID).domains.create({
	host: HOST,
	port: PORT,
});

console.log(domain.verificationState);
for (const { type, name, value } of domain.verificationRecords) {
	console.log(type, name, value);
}

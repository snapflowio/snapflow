import { Snapflow } from '@snapflow/sdk';

const NAME = 'Nightly backups';
const ENDPOINT = 'https://s3.eu-central-1.amazonaws.com';
const REGION = 'eu-central-1';
const BUCKET = 'acme-backups';

const { S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
if (!S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) {
	throw new Error('Set S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY first');
}

const snapflow = new Snapflow();

const destination = await snapflow.destinations.create({
	name: NAME,
	endpoint: ENDPOINT,
	region: REGION,
	bucket: BUCKET,
	accessKeyId: S3_ACCESS_KEY_ID,
	secretAccessKey: S3_SECRET_ACCESS_KEY,
	encryptionEnabled: true,
});

await snapflow.destination(destination.id).test();
console.log(destination.id);

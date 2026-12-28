import { Snapflow } from '@snapflow/sdk';

const CUSTOMER_TYPE = 'business';
const LEGAL_NAME = 'Example Shop GmbH';
const ADDRESS_LINE = 'Hauptstrasse 1';
const CITY = 'Berlin';
const POSTAL_CODE = '10115';
const COUNTRY = 'DE';
const TAX_ID = 'DE123456789';

const snapflow = new Snapflow();

const profile = await snapflow.billing.profile.update({
	customerType: CUSTOMER_TYPE,
	legalName: LEGAL_NAME,
	addressLine1: ADDRESS_LINE,
	city: CITY,
	postalCode: POSTAL_CODE,
	country: COUNTRY,
	taxId: TAX_ID,
});

console.log(profile.legalName, profile.updatedAt);

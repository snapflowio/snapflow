/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { InformationReturn } from '../enums/information-return.enum';

export const FILED_INFORMATION_RETURNS = [
	InformationReturn.NEC,
	InformationReturn.MISC,
] as const;

export type FiledInformationReturn = (typeof FILED_INFORMATION_RETURNS)[number];

export interface InformationReturnDefinition {
	formType: string;
	title: string;
	ombNumber: string;
	amountBox: string;
	amountColumn: string;
}

export const INFORMATION_RETURN_DEFINITIONS: Readonly<
	Record<FiledInformationReturn, InformationReturnDefinition>
> = {
	[InformationReturn.NEC]: {
		formType: '1099-NEC',
		title: 'Form 1099-NEC, Nonemployee Compensation',
		ombNumber: '1545-0116',
		amountBox: 'Box 1, Nonemployee compensation',
		amountColumn: 'Box 1 Nonemployee Compensation',
	},
	[InformationReturn.MISC]: {
		formType: '1099-MISC',
		title: 'Form 1099-MISC, Miscellaneous Information',
		ombNumber: '1545-0115',
		amountBox: 'Box 1, Rents',
		amountColumn: 'Box 1 Rents',
	},
};

export const CORRECTED_COPY_MARK = 'CORRECTED.';

export const RECIPIENT_COPY_LEGEND = [
	'Copy B For Recipient. Department of the Treasury, Internal Revenue Service.',
	'This is important tax information and is being furnished to the IRS. If you are required to file a return, a negligence penalty or other sanction may be imposed on you if this income is taxable and the IRS determines that it has not been reported.',
	'Report this amount on your tax return as the instructions for the form explain, for example on Schedule C or Schedule E (Form 1040). The full recipient instructions are at irs.gov/forms-pubs.',
] as const;

export const IRIS_CSV_COLUMN = {
	FORM_TYPE: 'Form Type',
	TAX_YEAR: 'Tax Year',
	PAYER_TIN: 'Payer TIN',
	PAYER_NAME: 'Payer Name',
	PAYER_ADDRESS: 'Payer Address',
	PAYER_PHONE: 'Payer Phone',
	RECIPIENT_TIN_TYPE: 'Recipient TIN Type',
	RECIPIENT_TIN: 'Recipient TIN',
	RECIPIENT_NAME: 'Recipient Name',
	RECIPIENT_SECOND_NAME: 'Recipient Second Name',
	RECIPIENT_ADDRESS_1: 'Recipient Address Line 1',
	RECIPIENT_ADDRESS_2: 'Recipient Address Line 2',
	RECIPIENT_CITY: 'Recipient City',
	RECIPIENT_STATE: 'Recipient State',
	RECIPIENT_POSTAL_CODE: 'Recipient ZIP Code',
	RECIPIENT_COUNTRY: 'Recipient Country',
	ACCOUNT_NUMBER: 'Account Number',
	FEDERAL_TAX_WITHHELD: 'Box 4 Federal Income Tax Withheld',
} as const;

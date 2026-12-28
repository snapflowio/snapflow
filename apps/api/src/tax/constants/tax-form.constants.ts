/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TaxFormKind } from '@snapflow/schemas/marketplace/enums/tax-form-kind.enum';

const PERJURY_DECLARATION =
	'Under penalties of perjury, I declare that I have examined the information on this form and to the best of my knowledge and belief it is true, correct, and complete. I further certify under penalties of perjury that:';

const WITHHOLDING_AGENT_AUTHORIZATION =
	'Furthermore, I authorize this form to be provided to any withholding agent that has control, receipt, or custody of the income of which I am the beneficial owner or any withholding agent that can disburse or make payments of the income of which I am the beneficial owner.';

const NEW_FORM_UNDERTAKING =
	'I agree that I will submit a new form within 30 days if any certification made on this form becomes incorrect.';

const PARTNERSHIP_INCOME_CLAUSES =
	"(c) the partner's share of a partnership's effectively connected taxable income; or (d) the partner's amount realized from the transfer of a partnership interest subject to withholding under section 1446(f)";

export interface TaxFormDefinition {
	kind: TaxFormKind;
	title: string;
	revision: string;
	certification: readonly string[];
	capacityStatement: string | null;
}

export const TAX_FORM_DEFINITIONS: Readonly<
	Record<TaxFormKind, TaxFormDefinition>
> = {
	[TaxFormKind.W9]: {
		kind: TaxFormKind.W9,
		title:
			'Substitute Form W-9, Request for Taxpayer Identification Number and Certification',
		revision: 'W-9 (Rev. March 2024)',
		certification: [
			'Under penalties of perjury, I certify that:',
			'1. The number shown on this form is my correct taxpayer identification number (or I am waiting for a number to be issued to me); and',
			'2. I am not subject to backup withholding because (a) I am exempt from backup withholding, or (b) I have not been notified by the Internal Revenue Service (IRS) that I am subject to backup withholding as a result of a failure to report all interest or dividends, or (c) the IRS has notified me that I am no longer subject to backup withholding; and',
			'3. I am a U.S. citizen or other U.S. person (defined in the instructions); and',
			'4. The FATCA code(s) entered on this form (if any) indicating that I am exempt from FATCA reporting is correct.',
			'The Internal Revenue Service does not require your consent to any provision of this document other than the certifications required to avoid backup withholding.',
		],
		capacityStatement: null,
	},
	[TaxFormKind.W8BEN]: {
		kind: TaxFormKind.W8BEN,
		title:
			'Substitute Form W-8BEN, Certificate of Foreign Status of Beneficial Owner for United States Tax Withholding and Reporting (Individuals)',
		revision: 'W-8BEN (Rev. October 2021)',
		certification: [
			PERJURY_DECLARATION,
			'I am the individual that is the beneficial owner (or am authorized to sign for the individual that is the beneficial owner) of all the income or proceeds to which this form relates or am using this form to document myself for chapter 4 purposes;',
			'The person named on line 1 of this form is not a U.S. person;',
			`This form relates to: (a) income not effectively connected with the conduct of a trade or business in the United States; (b) income effectively connected with the conduct of a trade or business in the United States but is not subject to tax under an applicable income tax treaty; ${PARTNERSHIP_INCOME_CLAUSES};`,
			'The person named on line 1 of this form is a resident of the treaty country listed on line 9 of the form (if any) within the meaning of the income tax treaty between the United States and that country; and',
			'For broker transactions or barter exchanges, the beneficial owner is an exempt foreign person as defined in the instructions.',
			WITHHOLDING_AGENT_AUTHORIZATION,
			NEW_FORM_UNDERTAKING,
		],
		capacityStatement:
			'I certify that I have the capacity to sign for the person identified on line 1 of this form.',
	},
	[TaxFormKind.W8BENE]: {
		kind: TaxFormKind.W8BENE,
		title:
			'Substitute Form W-8BEN-E, Certificate of Status of Beneficial Owner for United States Tax Withholding and Reporting (Entities), Part I and Part XXX',
		revision: 'W-8BEN-E (Rev. October 2021)',
		certification: [
			PERJURY_DECLARATION,
			'The entity identified on line 1 of this form is the beneficial owner of all the income or proceeds to which this form relates, is using this form to certify its status for chapter 4 purposes, or is submitting this form for purposes of section 6050W or 6050Y;',
			'The entity identified on line 1 of this form is not a U.S. person;',
			`This form relates to: (a) income not effectively connected with the conduct of a trade or business in the United States, (b) income effectively connected with the conduct of a trade or business in the United States but is not subject to tax under an income tax treaty, ${PARTNERSHIP_INCOME_CLAUSES}; and`,
			'For broker transactions or barter exchanges, the beneficial owner is an exempt foreign person as defined in the instructions.',
			'Furthermore, I authorize this form to be provided to any withholding agent that has control, receipt, or custody of the income of which the entity on line 1 is the beneficial owner or any withholding agent that can disburse or make payments of the income of which the entity on line 1 is the beneficial owner.',
			NEW_FORM_UNDERTAKING,
		],
		capacityStatement:
			'I certify that I have the capacity to sign for the entity identified on line 1 of this form.',
	},
};

export const ELECTRONIC_DELIVERY_DISCLOSURE: readonly string[] = [
	'I consent to receive my Form 1099 recipient copy electronically from the Snapflow dashboard instead of on paper.',
	'Without this consent Snapflow mails a paper copy to the address on this form. I can ask for a paper copy at any time, and withdraw this consent in writing to support, without losing any copy already issued.',
	'Snapflow notifies me by email when the copy is available. Viewing it needs a web browser that opens PDF files. I keep my email address and the address on this form current from the dashboard.',
	'Each copy stays available until October 15 of the year after the tax year it covers.',
];

export const BACKUP_WITHHOLDING_NOTE =
	'If the IRS has told you that you are currently subject to backup withholding, do not sign this form; contact support instead.';

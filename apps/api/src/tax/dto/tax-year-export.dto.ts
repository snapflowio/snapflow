/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ADMIN_NOTE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/admin-note.constants';
import {
	decimalString,
	safeDisplayString,
} from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import {
	TAX_EXPORT_DIGEST_HEADER,
	TAX_EXPORT_DIGEST_PATTERN,
	TAX_PROFILE_LIMITS,
} from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import * as z from 'zod';
import { requiredText } from '../../common/dto/fields/text.field';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { FILED_INFORMATION_RETURNS } from '../constants/information-return.constants';
import { informationReturnSchema } from '../enums/information-return.enum';
import { taxFilingKindSchema } from '../enums/tax-filing-kind.enum';
import {
	TaxFilingStatus,
	taxFilingStatusSchema,
} from '../enums/tax-filing-status.enum';
import { taxYear } from './fields/tax-year.field';

const part = (description: string) =>
	z.coerce.number().int().min(1).default(1).meta({ description });

const filingReference = requiredText(
	TAX_PROFILE_LIMITS.FILING_REFERENCE,
	'The IRIS receipt ID or confirmation number',
	safeDisplayString
);

const filedInformationReturn = z.enum(FILED_INFORMATION_RETURNS);

const taxExportDigest = (description: string) =>
	z.string().regex(TAX_EXPORT_DIGEST_PATTERN).meta({ description });

export const taxYearParamsSchema = z.strictObject({ year: taxYear });

export type TaxYearParamsDto = z.output<typeof taxYearParamsSchema>;

export const taxRecipientParamsSchema = z.strictObject({
	year: taxYear,
	organizationId: z.uuid(),
});

export type TaxRecipientParamsDto = z.output<typeof taxRecipientParamsSchema>;

export const taxYearExportQuerySchema = z.strictObject({
	informationReturn: filedInformationReturn.meta({
		description: 'The information return the file is for',
	}),
	part: part(
		'Which file of the year to download; each file holds at most the IRIS upload limit of records'
	),
});

export type TaxYearExportQueryDto = z.output<typeof taxYearExportQuerySchema>;

export const taxPaperCopiesQuerySchema = z.strictObject({
	part: part(
		'Which file of paper copies to download; see paperCopyParts of the year'
	),
});

export type TaxPaperCopiesQueryDto = z.output<typeof taxPaperCopiesQuerySchema>;

const taxReturnFactsFields = {
	informationReturn: filedInformationReturn,
	reportableMicroUsd: decimalString.meta({
		description: 'Earnings posted in the year less reductions, micro-USD',
	}),
	legalName: z.string().nullable(),
	businessName: z.string().nullable(),
	address: z.string().nullable(),
	taxpayerId: z.string().nullable().meta({
		description:
			'The identification number with all but its last digits masked; null when none is on file',
	}),
};

export const taxReturnFactsSchema = contract(
	'TaxReturnFacts',
	z.object(taxReturnFactsFields)
);

export type TaxReturnFactsDto = z.input<typeof taxReturnFactsSchema>;

const taxReturnFilingSchema = contract(
	'TaxReturnFiling',
	z.object({
		id: z.uuid(),
		correctsFilingId: z.uuid().nullable().meta({
			description:
				'The filing this one supersedes; null for the original return of the year',
		}),
		kind: taxFilingKindSchema,
		...taxReturnFactsFields,
		filingReference: z.string(),
		filedAt: z.iso.datetime().meta({
			description:
				'When the return was recorded as filed with the IRS; a receipt amendment keeps the time of the filing it amends',
		}),
		recordedAt: z.iso.datetime(),
		recordedByUserId: z.uuid(),
		recordedByEmail: z.string().nullable().meta({
			description: 'Null when the account of the staff member is gone',
		}),
		note: z.string().nullable().meta({
			description: 'Why the receipt ID was amended; null for other filings',
		}),
	})
);

export type TaxReturnFilingDto = z.input<typeof taxReturnFilingSchema>;

export const taxYearRecipientSchema = contract(
	'TaxYearRecipient',
	z.object({
		organizationId: z.uuid(),
		legalName: z.string().nullable(),
		reportableMicroUsd: decimalString.meta({
			description: 'Earnings posted in the year less reductions, micro-USD',
		}),
		informationReturn: informationReturnSchema,
		filingStatus: taxFilingStatusSchema,
		filingReference: z.string().nullable(),
		filedAt: nullableTimestamp,
		filings: z.array(taxReturnFilingSchema).meta({
			description:
				'What was recorded for the recipient, oldest first: the original return, every correction after it and every receipt amendment. A recorded filing never changes; the last entry is what the IRS holds now',
		}),
		closed: z.boolean().meta({
			description:
				'The year is closed for this recipient: amounts and form data are final, the return can be exported and filed, and the recipient can download the copy',
		}),
		tinOnFile: z.boolean(),
		electronicDelivery: z.boolean().meta({
			description:
				'The recipient consented to an electronic copy and the organization still exists; otherwise mail a paper copy',
		}),
		newerForm: z.boolean().meta({
			description:
				'The host signed a tax form after the one this year holds and the year would take it over: take it over before filing, or file a correction when the return is filed',
		}),
	})
);

export type TaxYearRecipientDto = z.input<typeof taxYearRecipientSchema>;

export const taxYearSummarySchema = contract(
	'TaxYearSummary',
	z.object({
		year: z.int(),
		recipients: z.array(taxYearRecipientSchema).meta({
			description:
				'The hosts with a return for the year and the hosts over the reporting threshold without one, for example on a Form W-8; a host without a return has filing status none',
		}),
		exportFiles: z
			.array(
				z.object({
					informationReturn: filedInformationReturn,
					parts: z.array(z.int().min(1)).meta({
						description:
							'The numbers of the export files of this information return that still hold a return to file, ascending. A file holds only the returns that are not filed yet; its number stays the same while other files are filed',
					}),
				})
			)
			.meta({
				description:
					'The information returns that have at least one return left to file, each with the export files to download',
			}),
		paperCopyParts: z.int().meta({
			description:
				'Files of paper recipient copies to print and mail; zero while the year is open',
		}),
	})
);

export type TaxYearSummaryDto = z.input<typeof taxYearSummarySchema>;

export const updateTaxFilingSchema = contract(
	'UpdateTaxFiling',
	z
		.strictObject({
			informationReturn: filedInformationReturn.optional(),
			filingStatus: z.literal(TaxFilingStatus.FILED).optional().meta({
				description:
					'Marks the return filed; from then on it only changes through a correction',
			}),
			filingReference: filingReference.optional(),
		})
		.refine(
			({ filingStatus, filingReference: reference }) =>
				(filingStatus === undefined) === (reference === undefined),
			{
				message:
					'A return is marked filed together with its confirmation number',
				path: ['filingReference'],
			}
		)
);

export type UpdateTaxFilingDto = z.output<typeof updateTaxFilingSchema>;

export const taxCorrectionQuerySchema = z.strictObject({
	informationReturn: filedInformationReturn.optional().meta({
		description:
			'The information return the corrected return is on, when the filed one is on the wrong form; the filed form when left out. Another form than the filed one makes the correction two filings: the filed return corrected to zero, and a new original return on this form',
	}),
});

export type TaxCorrectionQueryDto = z.output<typeof taxCorrectionQuerySchema>;

export const taxCorrectionPreviewSchema = contract(
	'TaxCorrectionPreview',
	z.object({
		corrects: taxReturnFilingSchema,
		corrected: taxReturnFactsSchema,
		taxpayerIdChanged: z.boolean().meta({
			description:
				'The full identification number differs from the filed one, also when its masked form looks the same. The same number signed again on a new tax form is not a change',
		}),
		formChanged: z.boolean().meta({
			description:
				'The corrected return is on another form than the filed one. The IRS takes this as two filings: first correct the filed return to a zero amount, then file the return shown here as a new original. Both receipt IDs are recorded',
		}),
		changed: z.boolean().meta({
			description:
				'False when the corrected return holds what the latest filing holds; there is nothing to correct then',
		}),
		electronicDelivery: z.boolean().meta({
			description:
				'The host gets the corrected recipient copy electronically, by the consent on the tax form the corrected return is from; otherwise mail a paper copy',
		}),
		digest: taxExportDigest(
			'Digest of the corrected return; send it back when the correction is recorded'
		),
	})
);

export type TaxCorrectionPreviewDto = z.input<
	typeof taxCorrectionPreviewSchema
>;

export const fileTaxCorrectionSchema = contract(
	'FileTaxCorrection',
	z
		.strictObject({
			informationReturn: filedInformationReturn.optional().meta({
				description:
					'The information return the corrected return is on, when the original was filed on the wrong form',
			}),
			digest: taxExportDigest(
				`The digest of the corrected return that was entered in IRIS, from its preview or the ${TAX_EXPORT_DIGEST_HEADER} response header of its export; the request is refused when the corrected return changed since`
			),
			filingReference: filingReference.meta({
				description:
					'The IRIS receipt ID of the corrected return; when the form changes, of the new original return on the new form',
			}),
			voidFilingReference: filingReference.optional().meta({
				description:
					'The IRIS receipt ID of the correction that set the filed return to zero on its old form. Required when the corrected return is on another form than the filed one (formChanged of the preview) and refused otherwise',
			}),
		})
		.refine(
			({ filingReference: reference, voidFilingReference }) =>
				voidFilingReference !== reference,
			{
				message:
					'The zero correction and the new return are two filings with two receipt IDs',
				path: ['voidFilingReference'],
			}
		)
);

export type FileTaxCorrectionDto = z.output<typeof fileTaxCorrectionSchema>;

export const amendTaxFilingReferenceSchema = contract(
	'AmendTaxFilingReference',
	z.strictObject({
		filingReference,
		note: z.string().trim().min(1).max(ADMIN_NOTE_MAX_LENGTH).meta({
			description: 'Why the recorded receipt ID is wrong; kept with the filing',
		}),
	})
);

export type AmendTaxFilingReferenceDto = z.output<
	typeof amendTaxFilingReferenceSchema
>;

export const fileTaxYearSchema = contract(
	'FileTaxYear',
	z.strictObject({
		informationReturn: filedInformationReturn,
		part: z.int().min(1).meta({
			description: 'The export file that was uploaded to IRIS',
		}),
		digest: taxExportDigest(
			`The ${TAX_EXPORT_DIGEST_HEADER} response header of the export file that was uploaded; the request is refused when the returns of the file changed since that download`
		),
		filingReference,
	})
);

export type FileTaxYearDto = z.output<typeof fileTaxYearSchema>;

export const taxYearFiledSchema = contract(
	'TaxYearFiled',
	z.object({
		year: z.int(),
		filed: z.int().meta({
			description: 'Returns of the file that went from ready to filed',
		}),
	})
);

export type TaxYearFiledDto = z.input<typeof taxYearFiledSchema>;

export const taxFilingSchema = contract(
	'TaxFiling',
	z.object({
		organizationId: z.uuid(),
		year: z.int(),
		informationReturn: informationReturnSchema,
		filingStatus: taxFilingStatusSchema,
		filingReference: z.string().nullable(),
		filedAt: nullableTimestamp,
	})
);

export type TaxFilingDto = z.input<typeof taxFilingSchema>;

export const invalidateTaxProfileParamsSchema = z.strictObject({
	organizationId: z.uuid(),
});

export type InvalidateTaxProfileParamsDto = z.output<
	typeof invalidateTaxProfileParamsSchema
>;

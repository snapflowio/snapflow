/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { COUNTRY_CODE_LENGTH } from '@snapflow/schemas/billing/constants/billing-profile.constants';
import {
	contract,
	discriminatedContract,
} from '@snapflow/schemas/common/utils/contract.util';
import { taxFormKindSchema } from '@snapflow/schemas/marketplace/enums/tax-form-kind.enum';
import { tinTypeSchema } from '@snapflow/schemas/marketplace/enums/tin-type.enum';
import {
	w8beneSubmission,
	w8benSubmission,
	w9Submission,
} from '@snapflow/schemas/marketplace/schemas/tax-profile.schema';
import * as z from 'zod';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { isCountryCode } from '../../location/utils/location-constraint.util';
import { taxProfileStatusSchema } from '../enums/tax-profile-status.enum';
import { taxYear } from './fields/tax-year.field';

const COUNTRY_CODE_ERROR = 'Must be an ISO 3166-1 alpha-2 country code';

type CountryCheck<Field extends string> = [
	(value: Record<Field, string>) => boolean,
	{
		error: string;
		path: PropertyKey[];
		when: (payload: z.core.ParsePayload) => boolean;
	},
];

function knownCountry<Field extends string>(field: Field): CountryCheck<Field> {
	const readable = z.object({
		[field]: z.string().length(COUNTRY_CODE_LENGTH),
	});
	return [
		(value) => isCountryCode(value[field]),
		{
			error: COUNTRY_CODE_ERROR,
			path: [field],
			when: (payload) => readable.safeParse(payload.value).success,
		},
	];
}

export const w9SubmissionSchema = contract(
	'W9Submission',
	w9Submission.refine(...knownCountry('country'))
);

export const w8benSubmissionSchema = contract(
	'W8BenSubmission',
	w8benSubmission
		.refine(...knownCountry('citizenshipCountry'))
		.refine(...knownCountry('country'))
);

export const w8beneSubmissionSchema = contract(
	'W8BenESubmission',
	w8beneSubmission
		.refine(...knownCountry('entityCountry'))
		.refine(...knownCountry('country'))
);

export const hostTaxProfileSubmissionSchema = contract(
	'HostTaxProfileSubmission',
	discriminatedContract('formKind', [
		w9SubmissionSchema,
		w8benSubmissionSchema,
		w8beneSubmissionSchema,
	])
);

export type HostTaxProfileSubmissionDto = z.output<
	typeof hostTaxProfileSubmissionSchema
>;

const taxFormDefinitionSchema = contract(
	'TaxFormDefinition',
	z.object({
		kind: taxFormKindSchema,
		title: z.string(),
		revision: z.string().meta({ description: 'The IRS form revision' }),
		certification: z.array(z.string()).meta({
			description:
				'The exact certification text the signer certifies, one paragraph per entry',
		}),
		capacityStatement: z.string().nullable(),
	})
);

export const hostTaxProfileSchema = contract(
	'HostTaxProfile',
	z.object({
		status: taxProfileStatusSchema,
		formRequired: z.boolean().meta({
			description:
				'Snapflow needs a new form before it can post earnings past the yearly threshold',
		}),
		formKind: taxFormKindSchema.nullable(),
		usPerson: z.boolean().nullable(),
		legalName: z.string().nullable(),
		country: z.string().nullable(),
		tinType: tinTypeSchema.nullable(),
		tinLast4: z.string().nullable().meta({
			description:
				'Last characters of the identification number on file: four, or two when the number is short',
		}),
		signedAt: nullableTimestamp,
		expiresAt: nullableTimestamp.meta({
			description: 'When the W-8 on file stops being valid; null for a W-9',
		}),
		requestedAt: nullableTimestamp,
		forms: z.array(taxFormDefinitionSchema),
		electronicDeliveryDisclosure: z.array(z.string()),
		backupWithholdingNote: z.string(),
		recipientCopyYears: z.array(z.int()).meta({
			description: 'Closed years with a Form 1099 recipient copy to download',
		}),
	})
);

export type HostTaxProfileDto = z.input<typeof hostTaxProfileSchema>;

export const taxRecipientCopyParamsSchema = z.strictObject({
	year: taxYear,
});

export type TaxRecipientCopyParamsDto = z.output<
	typeof taxRecipientCopyParamsSchema
>;

export const taxFormRecordSchema = contract(
	'TaxFormRecord',
	z.object({
		id: z.uuid(),
		current: z.boolean().meta({
			description:
				'The form on file now; every other entry was replaced by a later signature',
		}),
		formKind: taxFormKindSchema,
		usPerson: z.boolean(),
		legalName: z.string(),
		country: z.string(),
		tinType: tinTypeSchema,
		tinLast4: z.string().nullable(),
		signerName: z.string(),
		signedAt: z.iso.datetime(),
		expiresAt: nullableTimestamp,
		invalidatedAt: nullableTimestamp.meta({
			description:
				'When staff marked this form invalid; null when they did not',
		}),
		electronicDelivery: z.boolean(),
	})
);

export const taxFormHistorySchema = contract(
	'TaxFormHistory',
	z.object({
		forms: z.array(taxFormRecordSchema).meta({
			description:
				'Every tax form the organization signed, newest first. A signed form is never changed or replaced in place',
		}),
	})
);

export type TaxFormHistoryDto = z.input<typeof taxFormHistorySchema>;

export const taxFormParamsSchema = z.strictObject({
	organizationId: z.uuid(),
	formId: z.uuid(),
});

export type TaxFormParamsDto = z.output<typeof taxFormParamsSchema>;

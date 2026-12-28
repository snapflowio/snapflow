/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ABUSE_INTAKE_LIMITS } from '@snapflow/schemas/abuse/constants/abuse-intake.constants';
import { abuseReportCategorySchema } from '@snapflow/schemas/abuse/fields/abuse-report-category.field';
import { abuseReportUrlField } from '@snapflow/schemas/abuse/fields/abuse-report-url.field';
import { offsetDateTime } from '@snapflow/schemas/common/fields/date-time.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { ipAddress } from '../../common/dto/fields/ip-address.field';
import { requiredText } from '../../common/dto/fields/text.field';
import { NETWORKING_LIMITS } from '../../networking/constants/networking.constants';
import { ispComplaintProtocolSchema } from '../enums/isp-complaint-protocol.enum';

function attestation(description: string) {
	return z.literal(true).meta({ description });
}

export const dmcaNoticeSchema = contract(
	'DmcaNotice',
	z.strictObject({
		copyrightedWork: requiredText(
			ABUSE_INTAKE_LIMITS.maximumTextLength,
			'The copyrighted work claimed to be infringed (17 USC 512(c)(3)(A)(ii))'
		),
		infringingMaterial: requiredText(
			ABUSE_INTAKE_LIMITS.maximumTextLength,
			'The material claimed to be infringing, beyond its URL (17 USC 512(c)(3)(A)(iii))'
		),
		address: requiredText(
			ABUSE_INTAKE_LIMITS.maximumTextLength,
			'Postal address of the complaining party (512(c)(3)(A)(iv))'
		),
		phone: requiredText(
			ABUSE_INTAKE_LIMITS.maximumNameLength,
			'Telephone number of the complaining party (512(c)(3)(A)(iv))'
		),
		goodFaithBelief: attestation(
			'The use is not authorized by the owner, its agent or the law (512(c)(3)(A)(v))'
		),
		accurateAndAuthorized: attestation(
			'The notice is accurate and, under penalty of perjury, the sender is authorized to act for the owner (512(c)(3)(A)(vi))'
		),
		signature: requiredText(
			ABUSE_INTAKE_LIMITS.maximumSignatureLength,
			'Full legal name typed as the electronic signature (512(c)(3)(A)(i))'
		),
	})
);

export type DmcaNoticeDto = z.output<typeof dmcaNoticeSchema>;

const createAbuseReportFields = z.strictObject({
	category: abuseReportCategorySchema,
	url: abuseReportUrlField.meta({
		description:
			'Exact URL of the content; files are never accepted, including for CSAM',
	}),
	description: requiredText(
		ABUSE_INTAKE_LIMITS.maximumTextLength,
		'What is wrong with the content'
	),
	reporterName: z
		.string()
		.max(ABUSE_INTAKE_LIMITS.maximumNameLength)
		.optional()
		.meta({ description: 'Optional only for CSAM and threat-to-life reports' }),
	reporterEmail: z
		.email()
		.max(ABUSE_INTAKE_LIMITS.maximumEmailLength)
		.optional()
		.meta({ description: 'Optional only for CSAM and threat-to-life reports' }),
	goodFaith: attestation(
		'The reporter believes in good faith the report is accurate'
	),
	dmca: dmcaNoticeSchema
		.optional()
		.meta({ description: 'Required for copyright reports' }),
	humanVerificationToken: z
		.string()
		.nonempty()
		.meta({ description: 'Cloudflare Turnstile response token' }),
});

export const createAbuseReportSchema = contract(
	'CreateAbuseReport',
	createAbuseReportFields
);

export type CreateAbuseReportDto = z.output<typeof createAbuseReportSchema>;

export const createSignedInAbuseReportSchema = contract(
	'CreateSignedInAbuseReport',
	createAbuseReportFields.omit({
		reporterName: true,
		reporterEmail: true,
		humanVerificationToken: true,
	})
);

export type CreateSignedInAbuseReportDto = z.output<
	typeof createSignedInAbuseReportSchema
>;

const ispComplaintDetailsFields = z.strictObject({
	sourceAddress: ipAddress.meta({
		description: "The machine's public address named in the complaint",
	}),
	destinationAddress: ipAddress.meta({
		description: 'Destination address named in the complaint',
	}),
	destinationPort: z
		.int()
		.min(NETWORKING_LIMITS.minimumPort)
		.max(NETWORKING_LIMITS.maximumPort)
		.optional()
		.meta({ description: 'Destination port, when the complaint names one' }),
	protocol: ispComplaintProtocolSchema,
	observedFrom: offsetDateTime,
	observedUntil: offsetDateTime,
});

export const ispComplaintDetailsSchema = contract(
	'IspComplaintDetails',
	ispComplaintDetailsFields
);

export type IspComplaintDetailsDto = z.output<typeof ispComplaintDetailsSchema>;

export const createIspComplaintSchema = contract(
	'CreateIspComplaint',
	ispComplaintDetailsFields.extend({
		complaintText: requiredText(
			ABUSE_INTAKE_LIMITS.maximumTextLength,
			'The complaint text the ISP sent'
		),
	})
);

export type CreateIspComplaintDto = z.output<typeof createIspComplaintSchema>;

export const abuseReportReceiptSchema = contract(
	'AbuseReportReceipt',
	z.object({ id: z.uuid(), respondBy: z.iso.datetime() })
);

export type AbuseReportReceiptDto = z.input<typeof abuseReportReceiptSchema>;

export const dmcaCounterNoticeSchema = contract(
	'DmcaCounterNotice',
	z.strictObject({
		removedMaterial: requiredText(
			ABUSE_INTAKE_LIMITS.maximumTextLength,
			'The material that was removed or disabled and where it appeared before (17 USC 512(g)(3)(B))'
		),
		goodFaithMistake: attestation(
			'Under penalty of perjury, the material was removed as a result of mistake or misidentification (512(g)(3)(C))'
		),
		consentToJurisdiction: attestation(
			'Consent to the jurisdiction of the Federal District Court and to accept service of process from the complainant (512(g)(3)(D))'
		),
		address: requiredText(
			ABUSE_INTAKE_LIMITS.maximumTextLength,
			'Postal address of the subscriber (512(g)(3)(D))'
		),
		phone: requiredText(
			ABUSE_INTAKE_LIMITS.maximumNameLength,
			'Telephone number of the subscriber (512(g)(3)(D))'
		),
		signature: requiredText(
			ABUSE_INTAKE_LIMITS.maximumSignatureLength,
			'Full legal name typed as the electronic signature (512(g)(3)(A))'
		),
	})
);

export type DmcaCounterNoticeDto = z.output<typeof dmcaCounterNoticeSchema>;

export const appealAbuseDecisionSchema = contract(
	'AppealAbuseDecision',
	z.strictObject({
		appeal: requiredText(
			ABUSE_INTAKE_LIMITS.maximumTextLength,
			'Why the decision should be reversed'
		),
		counterNotice: dmcaCounterNoticeSchema.optional().meta({
			description: 'Required when the case includes a copyright report',
		}),
	})
);

export type AppealAbuseDecisionDto = z.output<typeof appealAbuseDecisionSchema>;

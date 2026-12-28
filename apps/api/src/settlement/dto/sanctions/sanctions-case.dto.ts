/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SANCTIONS_DECISION_NOTE_MAX_LENGTH,
	SANCTIONS_LICENCE_NUMBER_MAX_LENGTH,
} from '@snapflow/schemas/billing/constants/compliance-text.constants';
import {
	pageLimit,
	searchQuery,
} from '@snapflow/schemas/common/fields/query.field';
import {
	decimalString,
	safeDisplayString,
} from '@snapflow/schemas/common/fields/string.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../../common/dto/cursor-page.dto';
import { requiredText } from '../../../common/dto/fields/text.field';
import { nullableTimestamp } from '../../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../../common/utils/time.util';
import { SANCTIONS_CASE_QUERY } from '../../constants/sanctions.constants';
import type { SanctionedParty } from '../../entities/sanctions/sanctioned-party.entity';
import type { SanctionsAppeal } from '../../entities/sanctions/sanctions-appeal.entity';
import type { SanctionsCase } from '../../entities/sanctions/sanctions-case.entity';
import type { SanctionsSubject } from '../../entities/sanctions/sanctions-subject.entity';
import { sanctionedPartyKindSchema } from '../../enums/sanctions/sanctioned-party-kind.enum';
import { sanctionsCaseSideSchema } from '../../enums/sanctions/sanctions-case-side.enum';
import { sanctionsCaseStatusSchema } from '../../enums/sanctions/sanctions-case-status.enum';
import { sanctionsCaseStrengthSchema } from '../../enums/sanctions/sanctions-case-strength.enum';
import { sanctionsListSourceSchema } from '../../enums/sanctions/sanctions-list-source.enum';
import type { OrganizationMachineStanding } from '../../queries/sanctions/sanctions-case-details.query';
import type { SanctionsCaseSource } from '../../types/sanctions.types';
import type { BlockedPropertyStanding } from '../../utils/sanctions/blocked-property.util';
import { matchEvidence } from '../../utils/sanctions/sanctions-case-evidence.util';
import { bytes32Hex, evmAddress } from '../fields/evm.field';
import {
	adminSanctionsAppealSchema,
	toAdminSanctionsAppealDto,
} from './sanctions-appeal.dto';

export const sanctionsListedPartySchema = contract(
	'SanctionsListedParty',
	z.object({
		kind: sanctionedPartyKindSchema,
		name: z.string(),
		aliases: z.array(z.string()),
		dobYears: z.array(z.int()),
		nationalities: z.array(z.string()),
		countries: z.array(z.string()),
		programs: z.array(z.string()),
	})
);

export const sanctionsCaseSourceSchema = contract(
	'SanctionsCaseSource',
	z.object({
		source: sanctionsListSourceSchema,
		entryId: z.string(),
		score: z.number(),
		contentHash: z.string(),
		strength: sanctionsCaseStrengthSchema.meta({
			description: 'How strong this match was when it was screened',
		}),
		listed: sanctionsListedPartySchema.nullable().meta({
			description:
				'The list entry as it is stored now; null when the entry was removed from the list',
		}),
		matchedName: z.string().nullable().meta({
			description:
				'The name or alias of the list entry closest to a screened name',
		}),
		sharedCountries: z.array(z.string()).meta({
			description:
				'Screened countries that are also a country or nationality of the list entry',
		}),
	})
);

export const sanctionsScreenedSubjectSchema = contract(
	'SanctionsScreenedSubject',
	z.object({
		reference: z.string().meta({
			description:
				'What was screened: a user id, an organization id or a wallet address, by subject type',
		}),
		names: z.array(z.string()),
		address: evmAddress.nullable(),
		countries: z.array(z.string()),
		lastScreenedAt: nullableTimestamp,
	})
);

export const sanctionsCaseMachinesSchema = contract(
	'SanctionsCaseMachines',
	z.object({
		active: z.int().meta({
			description:
				'Machines of the organization that are not retired. Confirming the case orders each of them erased once its evacuation ended',
		}),
		held: z.int().meta({
			description: 'Machines held for evacuation, nothing erased',
		}),
		eraseOrdered: z.int().meta({
			description: 'Machines ordered to erase every workload and volume',
		}),
		erased: z.int().meta({
			description: 'Machines that reported the erase as done',
		}),
	})
);

export const sanctionsCaseSchema = contract(
	'SanctionsCase',
	z.object({
		id: z.uuid(),
		organizationId: z.uuid().nullable(),
		organizationName: z.string().nullable(),
		side: sanctionsCaseSideSchema,
		subjectType: z.string(),
		subjectId: z.string(),
		subject: sanctionsScreenedSubjectSchema.nullable().meta({
			description:
				'Who or what was screened; null for a case not opened by screening',
		}),
		machines: sanctionsCaseMachinesSchema,
		strength: sanctionsCaseStrengthSchema,
		sources: z.array(sanctionsCaseSourceSchema),
		status: sanctionsCaseStatusSchema,
		openedAt: z.iso.datetime(),
		reviewDueAt: z.iso.datetime(),
		decidedAt: nullableTimestamp,
		decidedByUserId: z.uuid().nullable(),
		decisionNote: z.string().nullable(),
		licenceNumber: z.string().nullable(),
		servicesStoppedAt: nullableTimestamp,
		depositsDeniedTxHash: bytes32Hex.nullable(),
		blockedPropertyMicroUsd: decimalString.meta({
			description:
				'Host earnings held as blocked property for this case, micro-USD: earnings taken back from the lock plus earnings not posted',
		}),
		blockedUnpostedMicroUsd: decimalString.meta({
			description:
				'The part of the blocked property that is collected earnings not posted, micro-USD',
		}),
		blockedPropertyTransferredMicroUsd: decimalString.meta({
			description:
				'Blocked property that executed batches moved to the Blocked Property Safe, micro-USD',
		}),
		blockedPropertyBatchOpen: z.boolean().meta({
			description: 'Whether a built batch waits to be executed and recorded',
		}),
		blockedPropertyReleasedAt: nullableTimestamp.meta({
			description: 'When the release batch was recorded as executed',
		}),
		appeal: adminSanctionsAppealSchema.nullable().meta({
			description: 'The latest appeal sent against this case',
		}),
	})
);

export type SanctionsCaseDto = z.input<typeof sanctionsCaseSchema>;

export interface SanctionsCaseDetails {
	readonly appeal: SanctionsAppeal | null;
	readonly property: BlockedPropertyStanding;
	readonly organizationName: string | null;
	readonly subject: SanctionsSubject | null;
	readonly machines: OrganizationMachineStanding | null;
	readonly listedParty: (source: SanctionsCaseSource) => SanctionedParty | null;
}

type SanctionsCaseSourceDto = z.input<typeof sanctionsCaseSourceSchema>;

function toSourceDto(
	source: SanctionsCaseSource,
	party: SanctionedParty | null,
	subject: SanctionsSubject | null
): SanctionsCaseSourceDto {
	return {
		source: source.source,
		entryId: source.entryId,
		score: source.score,
		contentHash: source.contentHash,
		strength: source.strength,
		listed: party && {
			kind: party.kind,
			name: party.primaryName,
			aliases: party.names.filter((name) => name !== party.primaryName),
			dobYears: party.dobYears,
			nationalities: party.nationalities,
			countries: party.countries,
			programs: party.programs,
		},
		...matchEvidence(subject, party),
	};
}

export function toSanctionsCaseDto(
	found: SanctionsCase,
	{
		appeal,
		property,
		organizationName,
		subject,
		machines,
		listedParty,
	}: SanctionsCaseDetails
): SanctionsCaseDto {
	return {
		id: found.id,
		organizationId: found.organizationId,
		organizationName,
		side: found.side,
		subjectType: found.subjectType,
		subjectId: found.subjectId,
		subject: subject && {
			reference: subject.reference,
			names: subject.names,
			address: subject.address,
			countries: subject.countries,
			lastScreenedAt: toIsoStringOrNull(subject.lastScreenedAt),
		},
		machines: {
			active: machines?.active ?? 0,
			held: machines?.held ?? 0,
			eraseOrdered: machines?.eraseOrdered ?? 0,
			erased: machines?.erased ?? 0,
		},
		strength: found.strength,
		sources: found.sources.map((source) =>
			toSourceDto(source, listedParty(source), subject)
		),
		status: found.status,
		openedAt: found.openedAt.toISOString(),
		reviewDueAt: found.reviewDueAt.toISOString(),
		decidedAt: toIsoStringOrNull(found.decidedAt),
		decidedByUserId: found.decidedByUserId,
		decisionNote: found.decisionNote,
		licenceNumber: found.licenceNumber,
		servicesStoppedAt: toIsoStringOrNull(found.servicesStoppedAt),
		depositsDeniedTxHash: found.depositsDeniedTxHash,
		blockedPropertyMicroUsd: found.blockedPropertyMicroUsd,
		blockedUnpostedMicroUsd: found.blockedUnpostedMicroUsd,
		blockedPropertyTransferredMicroUsd: (
			property.transferred.earnings + property.transferred.unposted
		).toString(),
		blockedPropertyBatchOpen: property.open,
		blockedPropertyReleasedAt: toIsoStringOrNull(property.releasedAt),
		appeal: appeal ? toAdminSanctionsAppealDto(appeal) : null,
	};
}

export const sanctionsCasePageSchema = cursorPage(
	'SanctionsCasePage',
	sanctionsCaseSchema
);

export type SanctionsCasePageDto = z.input<typeof sanctionsCasePageSchema>;

export const listSanctionsCasesQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	organizationId: z.uuid().optional(),
	query: searchQuery(
		'Organization name fragment, screened name fragment, or an exact case id, organization id, user id or wallet address'
	),
	status: sanctionsCaseStatusSchema.optional(),
	side: sanctionsCaseSideSchema.optional(),
	openAppeal: z.stringbool().optional(),
	limit: pageLimit(SANCTIONS_CASE_QUERY),
});

export type ListSanctionsCasesQueryDto = z.output<
	typeof listSanctionsCasesQuerySchema
>;

const reviewedStatus = sanctionsCaseStatusSchema.meta({
	description:
		'The case status the reviewer saw; the decision is refused when the case has changed since',
});

export const decideSanctionsCaseSchema = contract(
	'DecideSanctionsCase',
	z.strictObject({
		note: requiredText(
			SANCTIONS_DECISION_NOTE_MAX_LENGTH,
			'What the review found, kept with the case'
		),
		reviewedStatus,
	})
);

export type DecideSanctionsCaseDto = z.output<typeof decideSanctionsCaseSchema>;

export const licenseSanctionsCaseSchema = contract(
	'LicenseSanctionsCase',
	z.strictObject({
		note: requiredText(SANCTIONS_DECISION_NOTE_MAX_LENGTH),
		reviewedStatus,
		licenceNumber: safeDisplayString
			.min(1)
			.max(SANCTIONS_LICENCE_NUMBER_MAX_LENGTH)
			.meta({ description: 'The OFAC specific licence number' }),
	})
);

export type LicenseSanctionsCaseDto = z.output<
	typeof licenseSanctionsCaseSchema
>;

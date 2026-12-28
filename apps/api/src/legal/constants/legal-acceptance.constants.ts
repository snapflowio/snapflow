/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LegalDocumentKind } from '@snapflow/legal';
import type { OrganizationPermissions } from '@snapflow/organization-access';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { LegalAcceptanceKind } from '../enums/legal-acceptance-kind.enum';
import { LegalAcceptanceMethod } from '../enums/legal-acceptance-method.enum';

export const LEGAL_ROUTE = 'legal';

export const LEGAL_ACCEPTANCES_ROUTE = 'acceptances';

export const AcceptableLegalAcceptanceKind = {
	TERMS: LegalAcceptanceKind.TERMS,
	HOST_TERMS: LegalAcceptanceKind.HOST_TERMS,
	IMMEDIATE_PERFORMANCE_REQUEST:
		LegalAcceptanceKind.IMMEDIATE_PERFORMANCE_REQUEST,
} as const;

export type AcceptableLegalAcceptanceKind =
	(typeof AcceptableLegalAcceptanceKind)[keyof typeof AcceptableLegalAcceptanceKind];

export const acceptableLegalAcceptanceKindSchema = contract(
	'AcceptableLegalAcceptanceKind',
	z.enum(AcceptableLegalAcceptanceKind).meta({
		description:
			'A document a user accepts in the dashboard: the Terms of Service for themselves, the Host Terms for their organization, or, for a consumer organization in the EU, EEA, UK or Switzerland, the request to start the service at once under the consumer information',
	})
);

interface AcceptableLegalDocument {
	readonly document: LegalDocumentKind;
	readonly organizationPermissions: OrganizationPermissions | null;
	readonly method: LegalAcceptanceMethod | null;
}

export const ACCEPTABLE_LEGAL_DOCUMENTS: Readonly<
	Record<AcceptableLegalAcceptanceKind, AcceptableLegalDocument>
> = {
	[AcceptableLegalAcceptanceKind.TERMS]: {
		document: LegalDocumentKind.TERMS,
		organizationPermissions: null,
		method: null,
	},
	[AcceptableLegalAcceptanceKind.HOST_TERMS]: {
		document: LegalDocumentKind.HOST_TERMS,
		organizationPermissions: { listings: ['write'] },
		method: LegalAcceptanceMethod.HOST_LISTING,
	},
	[AcceptableLegalAcceptanceKind.IMMEDIATE_PERFORMANCE_REQUEST]: {
		document: LegalDocumentKind.CONSUMER_INFORMATION,
		organizationPermissions: { billing: ['manage'] },
		method: null,
	},
};

export const LegalAcceptanceEvents = {
	CONFIRM_IMMEDIATE_PERFORMANCE:
		'legal-acceptance.confirm-immediate-performance',
} as const;

const DOCUMENT_ACCEPTANCE_KEY_PREFIX = 'document-acceptance';

export function documentAcceptanceRequestKey(
	kind: AcceptableLegalAcceptanceKind,
	subjectId: string,
	version: string
): string {
	return `${DOCUMENT_ACCEPTANCE_KEY_PREFIX}/${kind}/${subjectId}/${version}`;
}

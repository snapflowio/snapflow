/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SanctionedPartyKind,
	SanctionsCaseSide,
	SanctionsCaseStatus,
	SanctionsCaseStrength,
	SanctionsListSource,
} from '@snapflow/api-client';
import { sentenceCase } from '#lib/utils/text.ts';

export const SANCTIONS_LIST_LABEL = {
	[SanctionsListSource.OfacSdn]: 'OFAC SDN',
	[SanctionsListSource.OfacConsolidated]: 'OFAC non-SDN',
	[SanctionsListSource.Eu]: 'EU',
	[SanctionsListSource.Uk]: 'UK',
	[SanctionsListSource.Un]: 'UN',
} as const satisfies Record<SanctionsListSource, string>;

export const SANCTIONS_CASE_STATUS_LABEL = {
	[SanctionsCaseStatus.PendingReview]: 'Pending review',
	[SanctionsCaseStatus.Confirmed]: 'Confirmed',
	[SanctionsCaseStatus.Cleared]: 'Cleared',
	[SanctionsCaseStatus.DelistingCandidate]: 'Delisting candidate',
	[SanctionsCaseStatus.Delisted]: 'Delisted',
	[SanctionsCaseStatus.Licensed]: 'Licensed',
} as const satisfies Record<SanctionsCaseStatus, string>;

export const SANCTIONS_CASE_SIDE_LABEL = {
	[SanctionsCaseSide.Customer]: 'Customer',
	[SanctionsCaseSide.Host]: 'Host',
} as const satisfies Record<SanctionsCaseSide, string>;

export const SANCTIONS_CASE_STRENGTH_LABEL = {
	[SanctionsCaseStrength.Strong]: 'Strong match',
	[SanctionsCaseStrength.Possible]: 'Possible match',
	[SanctionsCaseStrength.Region]: 'Blocked region',
} as const satisfies Record<SanctionsCaseStrength, string>;

export const SANCTIONED_PARTY_KIND_LABEL = {
	[SanctionedPartyKind.Individual]: 'Individual',
	[SanctionedPartyKind.Entity]: 'Entity',
	[SanctionedPartyKind.Vessel]: 'Vessel',
	[SanctionedPartyKind.Aircraft]: 'Aircraft',
	[SanctionedPartyKind.Other]: 'Other',
} as const satisfies Record<SanctionedPartyKind, string>;

export function sanctionsSubjectLabel(subjectType: string): string {
	return sentenceCase(subjectType).toLowerCase();
}

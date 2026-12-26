/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { LegalEntity } from '@snapflow/legal';
import type { Hash } from 'viem';
import { SANCTIONS_PROPERTY_DESCRIPTION } from '../../constants/sanctions.constants';
import type { SanctionsCase } from '../../entities/sanctions/sanctions-case.entity';
import type { SanctionsRejection } from '../../entities/sanctions/sanctions-rejection.entity';
import type { SanctionsSubject } from '../../entities/sanctions/sanctions-subject.entity';
import { SanctionsCaseSide } from '../../enums/sanctions/sanctions-case-side.enum';

export interface OfacReportContext {
	readonly holder: LegalEntity;
	readonly legalAuthority: string;
	readonly reportCase: SanctionsCase | null;
	readonly propertyCase: SanctionsCase | null;
	readonly subject: SanctionsSubject | null;
	readonly rejections: readonly SanctionsRejection[];
	readonly earningsBlockedTransactionHashes: readonly Hash[];
	readonly asOf: Date;
}

function property(
	reportCase: SanctionsCase,
	propertyCase: SanctionsCase | null
) {
	return [
		...(propertyCase
			? [
					{
						description: SANCTIONS_PROPERTY_DESCRIPTION.BLOCKED_EARNINGS,
						valueMicroUsd: propertyCase.blockedPropertyMicroUsd,
						caseId: propertyCase.id,
					},
				]
			: []),
		...(reportCase.side === SanctionsCaseSide.CUSTOMER
			? [
					{
						description: SANCTIONS_PROPERTY_DESCRIPTION.CUSTOMER_DATA,
						valueMicroUsd: '0',
					},
				]
			: []),
	];
}

export function ofacReportPayload(
	context: OfacReportContext
): Record<string, unknown> {
	const { reportCase, subject } = context;
	return {
		holder: {
			name: context.holder.name ?? null,
			address: context.holder.address ?? null,
			email: context.holder.email ?? null,
		},
		legalAuthority: context.legalAuthority,
		asOf: context.asOf.toISOString(),
		case: reportCase
			? {
					id: reportCase.id,
					side: reportCase.side,
					organizationId: reportCase.organizationId,
					status: reportCase.status,
					openedAt: reportCase.openedAt.toISOString(),
					blockedAt: (
						reportCase.servicesStoppedAt ?? reportCase.openedAt
					).toISOString(),
					decidedAt: reportCase.decidedAt?.toISOString() ?? null,
					listEntries: reportCase.sources,
					licenceNumber: reportCase.licenceNumber,
					depositsDeniedTransactionHash: reportCase.depositsDeniedTxHash,
					earningsBlockedTransactionHashes:
						context.earningsBlockedTransactionHashes,
					property: property(reportCase, context.propertyCase),
				}
			: null,
		subject: subject
			? {
					kind: subject.kind,
					names: subject.names,
					address: subject.address,
					countries: subject.countries,
				}
			: null,
		rejections: context.rejections.map((rejection) => ({
			id: rejection.id,
			kind: rejection.kind,
			party: rejection.party,
			propertyDescription: rejection.propertyDescription,
			valueMicroUsd: rejection.valueMicroUsd,
			legalAuthority: rejection.legalAuthority,
			rejectedAt: rejection.rejectedAt.toISOString(),
		})),
	};
}

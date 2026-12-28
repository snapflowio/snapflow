/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { AbuseAppeal } from '../../abuse/entities/abuse-appeal.entity';
import { AbuseCase } from '../../abuse/entities/abuse-case.entity';
import { AbuseCaseActionRecord } from '../../abuse/entities/abuse-case-action.entity';
import { AbuseCaseAction } from '../../abuse/enums/abuse-case-action.enum';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { AutoTopUp } from '../../settlement/entities/auto-top-up/auto-top-up.entity';
import { EarningsPostingItem } from '../../settlement/entities/earnings/earnings-posting-item.entity';
import { EarningsReduction } from '../../settlement/entities/earnings/earnings-reduction.entity';
import { HostOffset } from '../../settlement/entities/earnings/host-offset.entity';
import { SupplierAccount } from '../../settlement/entities/payouts/supplier-account.entity';
import { CustomerRefund } from '../../settlement/entities/refunds/customer-refund.entity';
import { SanctionsAppeal } from '../../settlement/entities/sanctions/sanctions-appeal.entity';
import { SanctionsCase } from '../../settlement/entities/sanctions/sanctions-case.entity';
import { SupportAccessGrant } from '../../support-access/entities/support-access-grant.entity';
import { SupportAccessGrantKind } from '../../support-access/enums/support-access-grant-kind.enum';
import { HostTaxFiling } from '../../tax/entities/host-tax-filing.entity';
import { HostTaxForm } from '../../tax/entities/host-tax-form.entity';
import { HostTaxProfile } from '../../tax/entities/host-tax-profile.entity';
import { HostTaxYear } from '../../tax/entities/host-tax-year.entity';
import { CREATED_ORDER } from '../constants/data-export.constants';
import { exportRow, exportRows, exportRowsInPages } from './export-rows.util';

async function identifiers<Row extends { id: string }>(
	rows: Promise<Row[]>
): Promise<{ $in: string[] }> {
	return { $in: (await rows).map(({ id }) => id) };
}

export async function exportComplianceRecords(
	manager: EntityManager,
	organizationId: string
) {
	const where = { organizationId };
	const hostWhere = { hostOrganizationId: organizationId };
	const abuseCaseId = await identifiers(
		manager.find(AbuseCase, where, { fields: ['id'] })
	);
	const caseId = await identifiers(
		manager.find(SanctionsCase, where, { fields: ['id'] })
	);
	const now = await databaseNow(manager);
	return {
		taxProfile: await exportRow(manager, HostTaxProfile, where, [
			'status',
			'requestedAt',
			'createdAt',
			'updatedAt',
		]),
		taxForms: exportRows(manager, HostTaxForm, where, [
			'formKind',
			'usPerson',
			'legalName',
			'businessName',
			'federalTaxClassification',
			'entityCountry',
			'citizenshipCountry',
			'addressLine1',
			'addressLine2',
			'city',
			'region',
			'postalCode',
			'country',
			'tinType',
			'tinLast4',
			'dateOfBirth',
			'signerName',
			'signerCapacity',
			'signedAt',
			'signatureIp',
			'perjuryCertificationVersion',
			'electronicDeliveryConsentAt',
			'formRevision',
			'expiresAt',
			'invalidatedAt',
		]),
		taxYears: exportRows(manager, HostTaxYear, where, [
			'year',
			'postedMicroUsd',
			'reducedMicroUsd',
			'withdrawnMicroUsd',
			'carriedPostedMicroUsd',
			'carriedWithdrawnMicroUsd',
			'formRequestedAt',
			'postingHeldAt',
			'usPerson',
			'recipient',
			'informationReturn',
			'filingStatus',
			'filedAt',
			'closedAt',
			'createdAt',
		]),
		taxFilings: exportRows(manager, HostTaxFiling, where, [
			'year',
			'correctsFilingId',
			'kind',
			'informationReturn',
			'postedMicroUsd',
			'reducedMicroUsd',
			'recipient',
			'filingReference',
			'filedAt',
			'recordedAt',
		]),
		hostEarnings: exportRows(manager, SupplierAccount, hostWhere, [
			'hostAddress',
			'machineId',
			'lockedMicroUsd',
			'availableMicroUsd',
			'nextUnlockAt',
			'postedTotalMicroUsd',
			'withdrawnTotalMicroUsd',
			'payoutAddress',
			'pendingPayoutAddress',
			'pendingEffectiveAt',
			'createdAt',
			'updatedAt',
		]),
		earningsPostings: exportRowsInPages(
			manager,
			EarningsPostingItem,
			hostWhere,
			[
				'id',
				'postingId',
				'hostAddress',
				'machineId',
				'amountMicroUsd',
				'unlockAt',
				'createdAt',
			],
			CREATED_ORDER
		),
		earningsReductions: exportRowsInPages(
			manager,
			EarningsReduction,
			hostWhere,
			[
				'id',
				'hostAddress',
				'amountMicroUsd',
				'reducedMicroUsd',
				'reason',
				'settledAt',
				'createdAt',
			],
			CREATED_ORDER
		),
		hostOffsets: exportRows(manager, HostOffset, hostWhere, [
			'id',
			'amountMicroUsd',
			'remainingMicroUsd',
			'reason',
			'earningsReductionId',
			'chargeIds',
			'createdAt',
			'expiresAt',
		]),
		refunds: exportRowsInPages(
			manager,
			CustomerRefund,
			{ customerOrganizationId: organizationId },
			[
				'id',
				'chargeIds',
				'amountMicroUsd',
				'consumptionTaxes',
				'reason',
				'remedy',
				'status',
				'treasuryTxHash',
				'createdAt',
				'paidAt',
			],
			CREATED_ORDER
		),
		autoTopUps: exportRows(manager, AutoTopUp, where, [
			'payerAddress',
			'enabledByUserId',
			'thresholdMicroUsd',
			'pausedAt',
			'lastAttemptAt',
			'lastTransactionHash',
			'lastFailedAt',
			'createdAt',
			'updatedAt',
		]),
		supportAccessGrants: exportRowsInPages(
			manager,
			SupportAccessGrant,
			{
				organizationId,
				$or: [
					{ kind: SupportAccessGrantKind.CUSTOMER },
					{
						kind: SupportAccessGrantKind.EMERGENCY,
						approvedAt: { $ne: null },
						noticeWithheld: false,
						notifyAfter: { $lte: now },
					},
				],
			},
			[
				'id',
				'kind',
				'reason',
				'grantedBy',
				'approvedAt',
				'revokedBy',
				'revokedAt',
				'expiresAt',
				'createdAt',
			],
			CREATED_ORDER,
			(grant) =>
				grant.kind === SupportAccessGrantKind.EMERGENCY
					? { ...grant, revokedBy: null }
					: grant
		),
		abuseCases: exportRows(manager, AbuseCase, where, [
			'id',
			'ownerKind',
			'ownerId',
			'workloadId',
			'status',
			'firstSeenAt',
			'lastSeenAt',
			'throttledAt',
			'notifiedAt',
			'suspendedAt',
			'resolvedAt',
			'previewDisabledAt',
			'capsTightenedAt',
			'egressBlockedAt',
			'pausedAt',
			'terminatedAt',
			'organizationSuspendedAt',
		]),
		abuseCaseActions: exportRows(
			manager,
			AbuseCaseActionRecord,
			{ abuseCaseId, action: { $ne: AbuseCaseAction.REFER } },
			['abuseCaseId', 'action', 'createdAt']
		),
		abuseAppeals: exportRows(manager, AbuseAppeal, where, [
			'abuseCaseId',
			'submittedBy',
			'text',
			'submittedAt',
			'decision',
			'decidedAt',
			'decisionReason',
		]),
		sanctionsCases: exportRows(manager, SanctionsCase, where, [
			'id',
			'side',
			'subjectType',
			'subjectId',
			'status',
			'openedAt',
			'reviewDueAt',
			'decidedAt',
			'servicesStoppedAt',
			'blockedPropertyMicroUsd',
		]),
		sanctionsAppeals: exportRows(manager, SanctionsAppeal, { caseId }, [
			'caseId',
			'submittedByUserId',
			'text',
			'submittedAt',
			'decision',
			'decidedAt',
		]),
	};
}

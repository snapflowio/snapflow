/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	EntityClass,
	EntityKey,
	EntityMetadata,
	MetadataStorage,
} from '@mikro-orm/core';
import { BillingLedgerOwnerKind } from '../../billing/constants/billing.constants';
import { BILLING_LEDGER_RETENTION_SETTING } from '../../billing/entities/billing-ledger.triggers';
import { BillingLedgerAccount } from '../../billing/entities/billing-ledger-account.entity';
import { BillingLineAdjustment } from '../../billing/entities/billing-line-adjustment.entity';
import { BillingLineItem } from '../../billing/entities/billing-line-item.entity';
import { BillingLineQuarantine } from '../../billing/entities/billing-line-quarantine.entity';
import { BillingReceipt } from '../../billing/entities/billing-receipt.entity';
import { StorageCharge } from '../../billing/entities/storage-charge.entity';
import { PaymentChannelCharge } from '../../settlement/entities/channels/payment-channel-charge.entity';
import { CollectionRun } from '../../settlement/entities/collection/collection-run.entity';
import { EarningsAllocation } from '../../settlement/entities/earnings/earnings-allocation.entity';
import { EarningsPosting } from '../../settlement/entities/earnings/earnings-posting.entity';
import { EarningsPostingItem } from '../../settlement/entities/earnings/earnings-posting-item.entity';
import { EarningsReduction } from '../../settlement/entities/earnings/earnings-reduction.entity';
import { HostOffset } from '../../settlement/entities/earnings/host-offset.entity';
import { SettlementEvent } from '../../settlement/entities/events/settlement-event.entity';
import { PaymentHistoryChannel } from '../../settlement/entities/history/payment-history-channel.entity';
import { PaymentHistoryClaimAttempt } from '../../settlement/entities/history/payment-history-claim-attempt.entity';
import { PaymentHistoryFeeSweep } from '../../settlement/entities/history/payment-history-fee-sweep.entity';
import { PaymentHistoryHostSettlement } from '../../settlement/entities/history/payment-history-host-settlement.entity';
import { PaymentHistoryVoucher } from '../../settlement/entities/history/payment-history-voucher.entity';
import { HostWithdrawal } from '../../settlement/entities/payouts/host-withdrawal.entity';
import { SupplierAccount } from '../../settlement/entities/payouts/supplier-account.entity';
import { CustomerRefund } from '../../settlement/entities/refunds/customer-refund.entity';
import { CustomerRefundLine } from '../../settlement/entities/refunds/customer-refund-line.entity';
import { SanctionsCase } from '../../settlement/entities/sanctions/sanctions-case.entity';
import { SettlementTransaction } from '../../settlement/entities/settlement-transaction.entity';
import { PaymentWallet } from '../../settlement/entities/wallets/payment-wallet.entity';
import { WalletTransaction } from '../../settlement/entities/wallets/wallet-transaction.entity';
import { EarningsPostingStatus } from '../../settlement/enums/earnings/earnings-posting-status.enum';
import { CustomerRefundStatus } from '../../settlement/enums/refunds/customer-refund-status.enum';
import {
	CHARGE_IS_POSTABLE_SQL,
	CHARGE_IS_UNCOVERED_SQL,
} from '../../settlement/queries/channels/charge-amounts.query';
import { VolumeUsagePeriod } from '../../usage/entities/volume-usage-period.entity';
import type {
	RetentionCondition,
	RetentionPeriods,
	RetentionTarget,
	SanctionsRetentionPeriods,
} from '../types/retention-target.types';
import { unreferencedGuards } from './retention-reference.util';
import { olderThanDays } from './retention-sql.util';
import { closedSanctionsCaseOlderThan } from './sanctions-record-retention.util';

const GUARD_SEPARATOR = '\n\t\tAND ';

interface FinancialRecord {
	readonly entity: EntityClass<object>;
	readonly ageProperty: string;
	readonly closed: RetentionCondition | null;
}

const financialRecord = <Entity extends object>(
	entity: EntityClass<Entity>,
	ageProperty: EntityKey<Entity>,
	closed: RetentionCondition | null = null
): FinancialRecord => ({ entity, ageProperty, closed });

const closedCharge = (chargeIdSql: string): RetentionCondition => ({
	sql: `EXISTS (SELECT 1 FROM payment_channel_charge charge
		WHERE charge.id = ${chargeIdSql}
		  AND charge."settledAt" IS NOT NULL
		  AND NOT (${CHARGE_IS_UNCOVERED_SQL})
		  AND NOT (${CHARGE_IS_POSTABLE_SQL}))`,
	bindings: [],
});

const FINANCIAL_RECORDS: readonly FinancialRecord[] = [
	financialRecord(EarningsAllocation, 'createdAt'),
	financialRecord(HostOffset, 'createdAt', {
		sql: '(target."remainingMicroUsd" = 0 OR target."expiresAt" < transaction_timestamp())',
		bindings: [],
	}),
	financialRecord(EarningsReduction, 'createdAt', {
		sql: 'target."settledAt" IS NOT NULL',
		bindings: [],
	}),
	financialRecord(EarningsPostingItem, 'createdAt'),
	financialRecord(EarningsPosting, 'createdAt', {
		sql: 'target.status IN (?, ?)',
		bindings: [EarningsPostingStatus.CONFIRMED, EarningsPostingStatus.FAILED],
	}),
	financialRecord(CollectionRun, 'startedAt'),
	financialRecord(HostWithdrawal, 'createdAt'),
	financialRecord(CustomerRefundLine, 'createdAt'),
	financialRecord(CustomerRefund, 'createdAt', {
		sql: 'target.status IN (?, ?)',
		bindings: [CustomerRefundStatus.PAID, CustomerRefundStatus.CANCELLED],
	}),
	financialRecord(
		VolumeUsagePeriod,
		'endAt',
		closedCharge('target."paymentChannelChargeId"')
	),
	financialRecord(PaymentChannelCharge, 'createdAt', closedCharge('target.id')),
	financialRecord(BillingLineAdjustment, 'createdAt'),
	financialRecord(BillingLineQuarantine, 'quarantinedAt'),
	financialRecord(BillingLineItem, 'createdAt'),
	financialRecord(BillingReceipt, 'issuedAt'),
	financialRecord(StorageCharge, 'createdAt'),
	financialRecord(SettlementEvent, 'createdAt'),
	financialRecord(SettlementTransaction, 'createdAt'),
	financialRecord(WalletTransaction, 'createdAt'),
	financialRecord(SupplierAccount, 'updatedAt', {
		sql: 'target."lockedMicroUsd" = 0 AND target."availableMicroUsd" = 0',
		bindings: [],
	}),
	financialRecord(PaymentHistoryVoucher, 'createdAt'),
	financialRecord(PaymentHistoryClaimAttempt, 'createdAt'),
	financialRecord(PaymentHistoryHostSettlement, 'createdAt'),
	financialRecord(PaymentHistoryFeeSweep, 'createdAt'),
	financialRecord(PaymentHistoryChannel, 'createdAt'),
];

const deletedOrganizationOlderThanDays = (organizationReference: string) =>
	`EXISTS (SELECT 1 FROM organization
		WHERE organization.id::text = ${organizationReference}
		  AND ${olderThanDays('organization."deletedAt"')})`;

function sanctionsCaseGuards(
	target: EntityMetadata,
	sanctionsRecordDays: number
): RetentionCondition[] {
	return target.relations.flatMap((property) =>
		property.targetMeta?.class === SanctionsCase
			? property.fieldNames.map((column) => {
					const closedCase = closedSanctionsCaseOlderThan(
						`target."${column}"`,
						sanctionsRecordDays
					);
					return {
						sql: `(target."${column}" IS NULL OR ${closedCase.sql})`,
						bindings: closedCase.bindings,
					};
				})
			: []
	);
}

function financialRecordTarget(
	metadata: MetadataStorage,
	{ entity, ageProperty, closed }: FinancialRecord,
	retentionDays: number,
	sanctionsRecordDays: number
): RetentionTarget {
	const target = metadata.get(entity);
	const ageColumn = target.props.find(({ name }) => name === ageProperty)
		?.fieldNames[0];
	if (!ageColumn) {
		throw new Error(
			`${target.className}.${ageProperty} is not a column, so its records cannot be aged`
		);
	}
	const conditions: RetentionCondition[] = [
		{ sql: olderThanDays(`target."${ageColumn}"`), bindings: [retentionDays] },
		...(closed ? [closed] : []),
		...sanctionsCaseGuards(target, sanctionsRecordDays),
		...unreferencedGuards(metadata, target).map((sql) => ({
			sql,
			bindings: [],
		})),
	];
	return {
		label: `${target.tableName} financial records`,
		entity,
		where: conditions.map(({ sql }) => sql).join(GUARD_SEPARATOR),
		bindings: conditions.flatMap(({ bindings }) => bindings),
	};
}

function ledgerAccountTarget(
	metadata: MetadataStorage,
	retentionDays: number
): RetentionTarget {
	return {
		label: 'ledger accounts of long-deleted organizations',
		entity: BillingLedgerAccount,
		where: [
			'target."ownerKind" = ?',
			deletedOrganizationOlderThanDays('target."ownerReference"'),
			...unreferencedGuards(metadata, metadata.get(BillingLedgerAccount)),
		].join(GUARD_SEPARATOR),
		bindings: [BillingLedgerOwnerKind.ORGANIZATION, retentionDays],
		transactionSetting: BILLING_LEDGER_RETENTION_SETTING,
	};
}

export function financialRecordPruneTargets(
	metadata: MetadataStorage,
	periods: RetentionPeriods,
	{ recordRetentionDays }: SanctionsRetentionPeriods
): RetentionTarget[] {
	return [
		{
			label: 'wallet links of long-deleted organizations',
			entity: PaymentWallet,
			where: [
				deletedOrganizationOlderThanDays('target."organizationId"::text'),
				...unreferencedGuards(metadata, metadata.get(PaymentWallet)),
			].join(GUARD_SEPARATOR),
			bindings: [periods.financialRecordDays],
		},
		...FINANCIAL_RECORDS.map((record) =>
			financialRecordTarget(
				metadata,
				record,
				periods.financialRecordDays,
				recordRetentionDays
			)
		),
		ledgerAccountTarget(metadata, periods.financialRecordDays),
	];
}

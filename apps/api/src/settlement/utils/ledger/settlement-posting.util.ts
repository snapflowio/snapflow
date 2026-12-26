/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BillingLedgerAccountCode,
	BillingLedgerDescriptionCode,
	BillingLedgerSourceType,
} from '../../../billing/constants/billing.constants';
import type { BillingLedgerPosting } from '../../../billing/services/ledger/billing-ledger.service';
import { refundTaxMicroUsd } from '../../../billing/utils/billing-profile/refund-consumption-tax.util';
import {
	platformAccount,
	receivableUncollectedAccount,
	supplierAccruedAccount,
} from '../../../billing/utils/ledger/billing-ledger-accounts.util';
import { LedgerPostingBuilder } from '../../../billing/utils/ledger/ledger-posting-builder.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import type { CustomerRefund } from '../../entities/refunds/customer-refund.entity';
import type { UncollectedWriteOffReason } from '../../enums/collection/uncollected-write-off-reason.enum';
import { CustomerRefundRemedy } from '../../enums/refunds/customer-refund-remedy.enum';

interface WriteOff {
	reference: string;
	customerOrganizationId: string;
	paymentChannelId: string;
	amountMicroUsd: bigint;
	reason: UncollectedWriteOffReason;
	at: Date;
}

interface SupplyRelease {
	reference: string;
	hostOrganizationId: string;
	chargeId: string;
	amountMicroUsd: bigint;
	at: Date;
}

type RefundPosted = Pick<
	CustomerRefund,
	| 'id'
	| 'customerOrganizationId'
	| 'amountMicroUsd'
	| 'unbilledMicroUsd'
	| 'consumptionTaxes'
	| 'remedy'
	| 'reason'
>;

export function uncollectedWriteOffPosting(
	writeOff: WriteOff
): BillingLedgerPosting {
	const amount = MicroUsd.of(writeOff.amountMicroUsd);
	return LedgerPostingBuilder.for({
		sourceType: BillingLedgerSourceType.UNCOLLECTED_WRITE_OFF,
		descriptionCode: BillingLedgerDescriptionCode.UNCOLLECTED_WRITTEN_OFF,
		sourceReference: writeOff.reference,
		effectiveAt: writeOff.at,
		metadata: {
			paymentChannelId: writeOff.paymentChannelId,
			reason: writeOff.reason,
		},
	})
		.debit(platformAccount(BillingLedgerAccountCode.BAD_DEBT), amount)
		.credit(
			receivableUncollectedAccount(writeOff.customerOrganizationId),
			amount
		)
		.build();
}

export function unpostedSupplyReleasePosting(
	release: SupplyRelease
): BillingLedgerPosting {
	const amount = MicroUsd.of(release.amountMicroUsd);
	return LedgerPostingBuilder.for({
		sourceType: BillingLedgerSourceType.UNPOSTED_SUPPLY_RELEASE,
		descriptionCode: BillingLedgerDescriptionCode.UNPOSTED_SUPPLY_RELEASED,
		sourceReference: release.reference,
		effectiveAt: release.at,
		metadata: { chargeId: release.chargeId },
	})
		.debit(supplierAccruedAccount(release.hostOrganizationId), amount)
		.credit(platformAccount(BillingLedgerAccountCode.SUPPLIER_COST), amount)
		.build();
}

export function supplyAccrualRestorePosting(
	restore: SupplyRelease
): BillingLedgerPosting {
	const amount = MicroUsd.of(restore.amountMicroUsd);
	return LedgerPostingBuilder.for({
		sourceType: BillingLedgerSourceType.SUPPLY_ACCRUAL_RESTORE,
		descriptionCode: BillingLedgerDescriptionCode.SUPPLY_ACCRUAL_RESTORED,
		sourceReference: restore.reference,
		effectiveAt: restore.at,
		metadata: { chargeId: restore.chargeId },
	})
		.debit(platformAccount(BillingLedgerAccountCode.SUPPLIER_COST), amount)
		.credit(supplierAccruedAccount(restore.hostOrganizationId), amount)
		.build();
}

export function customerRefundPosting(
	refund: RefundPosted,
	at: Date
): BillingLedgerPosting | null {
	const amount = MicroUsd.parse(refund.amountMicroUsd).subtract(
		MicroUsd.parse(refund.unbilledMicroUsd)
	);
	if (!amount.isPositive()) return null;
	const tax = MicroUsd.of(refundTaxMicroUsd(refund.consumptionTaxes));
	if (tax.greaterThan(amount)) {
		throw new Error(`Refund ${refund.id} gives back more VAT than it refunds`);
	}
	return LedgerPostingBuilder.for({
		sourceType: BillingLedgerSourceType.CUSTOMER_REFUND,
		descriptionCode: BillingLedgerDescriptionCode.CUSTOMER_REFUNDED,
		sourceReference: refund.id,
		effectiveAt: at,
		metadata: { remedy: refund.remedy, reason: refund.reason },
	})
		.debitIfPositive(
			platformAccount(BillingLedgerAccountCode.REFUNDS),
			amount.subtract(tax)
		)
		.debitIfPositive(
			platformAccount(BillingLedgerAccountCode.CONSUMPTION_TAX_PAYABLE),
			tax
		)
		.credit(
			refund.remedy === CustomerRefundRemedy.CREDIT
				? receivableUncollectedAccount(refund.customerOrganizationId)
				: platformAccount(BillingLedgerAccountCode.TREASURY_WALLET),
			amount
		)
		.build();
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { BillingEvidenceStatus } from '../../../billing/constants/billing.constants';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { FORFEITABLE_CREDIT_REASONS } from '../../enums/refunds/customer-refund-reason.enum';
import { CustomerRefundRemedy } from '../../enums/refunds/customer-refund-remedy.enum';
import { CustomerRefundStatus } from '../../enums/refunds/customer-refund-status.enum';
import type { EscrowIdentity } from '../../types/escrow.types';
import { CHARGE_IS_UNPOSTED_SQL } from '../channels/charge-amounts.query';

const CUSTOMER_BILLING_UNSETTLED_SQL = `SELECT EXISTS (
		SELECT 1 FROM payment_channel_charge charge
		JOIN payment_channel channel ON channel.id = charge."paymentChannelId"
		WHERE channel."chainId" = ? AND channel."contractAddress" = ?
		  AND channel."customerOrganizationId" = ?
		  AND charge."settledAt" IS NULL
	) OR EXISTS (
		SELECT 1 FROM billing_line_item line
		WHERE line."customerOrganizationId" = ? AND line."evidenceStatus" = ?
	) AS unsettled`;

export async function customerBillingUnsettled(
	manager: EntityManager,
	escrow: EscrowIdentity,
	organizationId: string
): Promise<boolean> {
	const [row] = await manager.execute<{ unsettled: boolean }[]>(
		CUSTOMER_BILLING_UNSETTLED_SQL,
		[
			escrow.chainId,
			escrow.contractAddress,
			organizationId,
			organizationId,
			BillingEvidenceStatus.PENDING,
		]
	);
	return row?.unsettled ?? false;
}

const HOST_FUNDS_HELD_SQL = `SELECT EXISTS (
		SELECT 1 FROM supplier_account account
		WHERE account."chainId" = ? AND account."contractAddress" = ?
		  AND account."hostOrganizationId" = ?
		  AND (account."lockedMicroUsd" > 0 OR account."availableMicroUsd" > 0)
	) OR EXISTS (
		SELECT 1 FROM payment_channel_charge charge
		WHERE charge."hostOrganizationId" = ?
		  AND ${CHARGE_IS_UNPOSTED_SQL}
	) AS held`;

export async function hostFundsHeld(
	manager: EntityManager,
	payouts: EscrowIdentity,
	organizationId: string
): Promise<boolean> {
	const [row] = await manager.execute<{ held: boolean }[]>(
		HOST_FUNDS_HELD_SQL,
		[payouts.chainId, payouts.contractAddress, organizationId, organizationId]
	);
	return row?.held ?? false;
}

export async function hostPayoutPinned(
	manager: EntityManager,
	payouts: EscrowIdentity,
	organizationId: string
): Promise<boolean> {
	const [row] = await manager.execute<{ pinned: boolean }[]>(
		`SELECT EXISTS (
			SELECT 1 FROM supplier_account account
			WHERE account."chainId" = ? AND account."contractAddress" = ?
			  AND account."hostOrganizationId" = ?
			  AND account."payoutAddress" IS NOT NULL
		) AS pinned`,
		[payouts.chainId, payouts.contractAddress, organizationId]
	);
	return row?.pinned ?? false;
}

export async function customerRefundPending(
	manager: EntityManager,
	organizationId: string
): Promise<boolean> {
	const [row] = await manager.execute<{ pending: boolean }[]>(
		`SELECT EXISTS (
			SELECT 1 FROM customer_refund refund
			WHERE refund."customerOrganizationId" = ? AND refund.status IN (?, ?)
		) AS pending`,
		[
			organizationId,
			CustomerRefundStatus.AWAITING_TREASURY,
			CustomerRefundStatus.BLOCKED,
		]
	);
	return row?.pending ?? false;
}

export async function refundableCreditGranted(
	manager: EntityManager,
	organizationId: string
): Promise<MicroUsd> {
	const [row] = await manager.execute<{ granted: string }[]>(
		`SELECT COALESCE(SUM(refund."amountMicroUsd"), 0)::text AS granted
		 FROM customer_refund refund
		 WHERE refund."customerOrganizationId" = ? AND refund.remedy = ?
		   AND refund.status = ? AND refund.reason NOT IN (?)`,
		[
			organizationId,
			CustomerRefundRemedy.CREDIT,
			CustomerRefundStatus.PAID,
			FORFEITABLE_CREDIT_REASONS,
		]
	);
	return row ? MicroUsd.parse(row.granted) : MicroUsd.ZERO;
}

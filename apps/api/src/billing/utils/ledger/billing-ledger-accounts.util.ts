/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BILLING_LEDGER_PLATFORM_OWNER,
	BillingLedgerAccountCode,
	BillingLedgerOwnerKind,
} from '../../constants/billing.constants';
import type { BillingLedgerAccountReference } from '../../services/ledger/billing-ledger.service';

type OrganizationAccountCode =
	| typeof BillingLedgerAccountCode.ESCROW_CUSTOMER_FREE
	| typeof BillingLedgerAccountCode.ESCROW_CUSTOMER_PENDING
	| typeof BillingLedgerAccountCode.RECEIVABLE_UNCOLLECTED
	| typeof BillingLedgerAccountCode.SUPPLIER_ACCRUED
	| typeof BillingLedgerAccountCode.SUPPLIER_POSTED;

type PlatformAccountCode = Exclude<
	BillingLedgerAccountCode,
	OrganizationAccountCode
>;

function organizationAccount(
	organizationId: string,
	accountCode: OrganizationAccountCode
): BillingLedgerAccountReference {
	return {
		ownerKind: BillingLedgerOwnerKind.ORGANIZATION,
		ownerReference: organizationId,
		accountCode,
	};
}

export function escrowCustomerFreeAccount(
	organizationId: string
): BillingLedgerAccountReference {
	return organizationAccount(
		organizationId,
		BillingLedgerAccountCode.ESCROW_CUSTOMER_FREE
	);
}

export function escrowCustomerPendingAccount(
	organizationId: string
): BillingLedgerAccountReference {
	return organizationAccount(
		organizationId,
		BillingLedgerAccountCode.ESCROW_CUSTOMER_PENDING
	);
}

export function receivableUncollectedAccount(
	organizationId: string
): BillingLedgerAccountReference {
	return organizationAccount(
		organizationId,
		BillingLedgerAccountCode.RECEIVABLE_UNCOLLECTED
	);
}

export function supplierAccruedAccount(
	hostOrganizationId: string
): BillingLedgerAccountReference {
	return organizationAccount(
		hostOrganizationId,
		BillingLedgerAccountCode.SUPPLIER_ACCRUED
	);
}

export function supplierPostedAccount(
	hostOrganizationId: string
): BillingLedgerAccountReference {
	return organizationAccount(
		hostOrganizationId,
		BillingLedgerAccountCode.SUPPLIER_POSTED
	);
}

export function platformAccount(
	accountCode: PlatformAccountCode
): BillingLedgerAccountReference {
	return {
		ownerKind: BillingLedgerOwnerKind.PLATFORM,
		ownerReference: BILLING_LEDGER_PLATFORM_OWNER,
		accountCode,
	};
}

export function escrowMemoContraAccount(): BillingLedgerAccountReference {
	return {
		ownerKind: BillingLedgerOwnerKind.PLATFORM,
		ownerReference: BILLING_LEDGER_PLATFORM_OWNER,
		accountCode: BillingLedgerAccountCode.ESCROW_CUSTOMER_FREE,
	};
}

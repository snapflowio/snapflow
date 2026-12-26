/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { APIError } from 'better-auth/api';
import { isChainUnreachable } from '../../../common/utils/error/chain-unreachable.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import type { TypedConfigService } from '../../../config/services/typed-config.service';
import {
	ACCOUNT_HAS_LIVE_RESOURCES_CODE,
	ACCOUNT_OWNS_SHARED_ORGANIZATIONS_CODE,
	LIVE_ORGANIZATION_RESOURCE_LABEL,
	type LiveOrganizationResource,
} from '../../../organization/constants/live-organization-resource.constants';
import type { OrganizationOwnershipService } from '../../../organization/services/organization-ownership.service';
import {
	CUSTOMER_HELD_FUNDS,
	HELD_FUND_LABEL,
	type HeldFund,
	HeldFundsErrorCode,
} from '../../../settlement/constants/held-funds.constants';
import type {
	HeldFundsService,
	OrganizationFunds,
} from '../../../settlement/services/funds/held-funds.service';
import { AccountDeletionPlan } from '../../enums/account-deletion-plan.enum';

const ACCOUNT_FUNDS_UNREADABLE_MESSAGE =
	'Your wallet balance cannot be read right now; retry shortly before deleting your account';

const CENTS_PER_USD = 100;

export interface AccountDeletionDependencies {
	ownership: Pick<
		OrganizationOwnershipService,
		'findSoleOwnedOrganizations' | 'findLiveResources'
	>;
	heldFunds: Pick<HeldFundsService, 'funds'>;
}

export interface AccountDeletionState {
	sharedOrganizations: string[];
	liveResources: LiveOrganizationResource[];
	heldFunds: HeldFund[];
	customerFunds: MicroUsd;
	forfeitableCredit: MicroUsd;
}

export function accountDeletionForfeitMax(
	config: Pick<TypedConfigService, 'getOrThrow'>
): MicroUsd {
	return MicroUsd.fromCents(
		config.getOrThrow('consumer').accountDeletionForfeitMaxUsd * CENTS_PER_USD
	);
}

function combinedFunds(funds: readonly OrganizationFunds[]): OrganizationFunds {
	return {
		held: [...new Set(funds.flatMap(({ held }) => held))],
		customerFunds: MicroUsd.sum(
			funds.map(({ customerFunds }) => customerFunds)
		),
		forfeitableCredit: MicroUsd.sum(
			funds.map(({ forfeitableCredit }) => forfeitableCredit)
		),
	};
}

export async function accountDeletionState(
	dependencies: AccountDeletionDependencies,
	userId: string
): Promise<AccountDeletionState> {
	try {
		return await findState(dependencies, userId);
	} catch (error) {
		if (!isChainUnreachable(error)) throw error;
		throw APIError.from('SERVICE_UNAVAILABLE', {
			code: HeldFundsErrorCode.FUNDS_UNREADABLE,
			message: ACCOUNT_FUNDS_UNREADABLE_MESSAGE,
		});
	}
}

async function findState(
	{ ownership, heldFunds }: AccountDeletionDependencies,
	userId: string
): Promise<AccountDeletionState> {
	const soleOwned = await ownership.findSoleOwnedOrganizations(userId);
	const [liveResources, funds] = await Promise.all([
		Promise.all(soleOwned.map(({ id }) => ownership.findLiveResources(id))),
		Promise.all(soleOwned.map(({ id }) => heldFunds.funds(id))),
	]);
	const combined = combinedFunds(funds);
	return {
		sharedOrganizations: soleOwned
			.filter(({ personal }) => !personal)
			.map(({ name }) => name),
		liveResources: [...new Set(liveResources.flat())],
		heldFunds: combined.held,
		customerFunds: combined.customerFunds,
		forfeitableCredit: combined.forfeitableCredit,
	};
}

export function accountDeletionPlan(
	state: AccountDeletionState,
	forfeitMax: MicroUsd
): AccountDeletionPlan {
	if (state.sharedOrganizations.length > 0 || state.liveResources.length > 0) {
		return AccountDeletionPlan.BLOCKED;
	}
	if (state.heldFunds.length === 0) return AccountDeletionPlan.READY;
	if (!state.heldFunds.every((fund) => CUSTOMER_HELD_FUNDS.includes(fund))) {
		return AccountDeletionPlan.BLOCKED;
	}
	return state.customerFunds.atMost(forfeitMax)
		? AccountDeletionPlan.FORFEIT
		: AccountDeletionPlan.WITHDRAW;
}

export function accountDeletionAllowed(
	state: AccountDeletionState,
	forfeitMax: MicroUsd,
	waived: MicroUsd | null
): boolean {
	switch (accountDeletionPlan(state, forfeitMax)) {
		case AccountDeletionPlan.READY:
			return true;
		case AccountDeletionPlan.FORFEIT:
			return waived?.equals(state.customerFunds) === true;
		case AccountDeletionPlan.WITHDRAW:
		case AccountDeletionPlan.BLOCKED:
			return false;
	}
}

export function assertNoAccountLiveResources(
	liveResources: readonly LiveOrganizationResource[]
): void {
	if (liveResources.length === 0) return;
	throw APIError.from('CONFLICT', {
		code: ACCOUNT_HAS_LIVE_RESOURCES_CODE,
		message: `The account still owns ${liveResources.map((resource) => LIVE_ORGANIZATION_RESOURCE_LABEL[resource]).join(', ')}. Delete them before deleting the account.`,
	});
}

export function assertAccountStateDeletable({
	sharedOrganizations,
	liveResources,
	heldFunds,
}: Pick<
	AccountDeletionState,
	'sharedOrganizations' | 'liveResources' | 'heldFunds'
>): void {
	if (sharedOrganizations.length > 0) {
		throw APIError.from('CONFLICT', {
			code: ACCOUNT_OWNS_SHARED_ORGANIZATIONS_CODE,
			message: `The account is the only owner of ${sharedOrganizations.join(', ')}. Transfer ownership or delete those organizations before deleting the account.`,
		});
	}
	assertNoAccountLiveResources(liveResources);
	if (heldFunds.length === 0) return;
	throw APIError.from('CONFLICT', {
		code: HeldFundsErrorCode.ACCOUNT_HOLDS_FUNDS,
		message: `The account still holds ${heldFunds.map((fund) => HELD_FUND_LABEL[fund]).join(', ')}. Withdraw them before deleting the account.`,
	});
}

export async function assertAccountDeletable(
	dependencies: AccountDeletionDependencies,
	userId: string
): Promise<void> {
	assertAccountStateDeletable(await accountDeletionState(dependencies, userId));
}

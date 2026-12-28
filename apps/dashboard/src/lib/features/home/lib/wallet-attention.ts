/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type TeamWallet, TeamWalletOwnerStatus } from '@snapflow/api-client';
import {
	WalletSection,
	walletSectionHref,
} from '#lib/features/billing/lib/funding/billing-wallet.ts';
import { pluralize } from '#lib/utils/text.ts';
import {
	AttentionArea,
	type AttentionItem,
	AttentionSeverity,
} from './attention-item.ts';

export const WalletAttentionId = {
	KeyRemoval: 'wallet-key-removal',
	KeyRequests: 'wallet-key-requests',
} as const;

const REVIEW_KEYS = {
	label: 'Review keys',
	href: walletSectionHref(WalletSection.Keys),
};

function keyRemoval(wallet: TeamWallet): AttentionItem | null {
	if (!wallet.keyRemovalRequired) return null;
	return {
		id: WalletAttentionId.KeyRemoval,
		area: AttentionArea.Billing,
		severity: AttentionSeverity.Action,
		tone: 'error',
		title: 'Remove a former member key from the team wallet',
		description:
			'Snapflow no longer relays their signatures, but their passkey still owns the wallet until a team admin removes it.',
		action: REVIEW_KEYS,
		global: true,
	};
}

function keyRequests(wallet: TeamWallet): AttentionItem | null {
	const pending = wallet.owners.filter(
		(owner) => owner.status === TeamWalletOwnerStatus.PendingAdd
	).length;
	if (pending === 0) return null;
	return {
		id: WalletAttentionId.KeyRequests,
		area: AttentionArea.Billing,
		severity: AttentionSeverity.Action,
		tone: 'info',
		title: `${pluralize(pending, 'member')} waiting for a team wallet key`,
		description: 'Approve their keys so they can sign wallet transactions.',
		action: REVIEW_KEYS,
		global: false,
		count: pending,
	};
}

export function walletAttentionItems(
	wallet: TeamWallet | null | undefined,
	canManageKeys: boolean
): AttentionItem[] {
	if (!(wallet && canManageKeys)) return [];
	return [keyRemoval(wallet), keyRequests(wallet)].filter(
		(item) => item !== null
	);
}

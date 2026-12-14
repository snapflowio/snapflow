/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	RecoveryOwnerKind,
	TeamWalletOwnerStatus,
	WalletTransactionStatus,
} from '@snapflow/api-client';
import type { StatusBadge } from '#lib/components/ui/status-badge.ts';

interface RecoveryKindCopy {
	label: string;
	description: string;
}

export const WALLET_TRANSACTION_BADGES = {
	[WalletTransactionStatus.Queued]: { label: 'Queued', variant: 'neutral' },
	[WalletTransactionStatus.Sent]: { label: 'Sent', variant: 'neutral' },
	[WalletTransactionStatus.Succeeded]: {
		label: 'Confirmed',
		variant: 'success',
	},
	[WalletTransactionStatus.Failed]: { label: 'Failed', variant: 'error' },
} as const satisfies Record<WalletTransactionStatus, StatusBadge>;

export const OWNER_STATUS_BADGES = {
	[TeamWalletOwnerStatus.PendingAdd]: {
		label: 'Waiting for approval',
		variant: 'warning',
	},
	[TeamWalletOwnerStatus.Active]: { label: 'Active', variant: 'success' },
	[TeamWalletOwnerStatus.PendingRemoval]: {
		label: 'Left the team',
		variant: 'error',
	},
	[TeamWalletOwnerStatus.Removed]: { label: 'Removed', variant: 'neutral' },
} as const satisfies Record<TeamWalletOwnerStatus, StatusBadge>;

export const RECOVERY_KINDS = {
	[RecoveryOwnerKind.Phrase]: {
		label: 'Recovery phrase',
		description:
			'12 words you write down and keep offline. They are created in this browser and never sent to Snapflow.',
	},
	[RecoveryOwnerKind.Wallet]: {
		label: 'Existing wallet',
		description:
			'A wallet you already control, such as a hardware wallet. Connect it and sign a message to prove it is yours.',
	},
} as const satisfies Record<RecoveryOwnerKind, RecoveryKindCopy>;

export const RECOVERY_KIND_OPTIONS = Object.values(RecoveryOwnerKind).map(
	(value) => ({ value, label: RECOVERY_KINDS[value].label })
);

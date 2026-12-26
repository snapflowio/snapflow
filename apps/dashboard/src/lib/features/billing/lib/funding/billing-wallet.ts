/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Path, resolvePath } from '#lib/routing/paths.ts';

export const WalletSection = {
	Overview: 'overview',
	Keys: 'keys',
	Recovery: 'recovery',
	Activity: 'activity',
} as const;

export type WalletSection = (typeof WalletSection)[keyof typeof WalletSection];

interface WalletSectionMeta {
	title: string;
	description: string;
	path: Path;
}

export const WALLET_SECTION_META: Readonly<
	Record<WalletSection, WalletSectionMeta>
> = {
	[WalletSection.Overview]: {
		title: 'Team wallet',
		description: 'The team wallet that pays for what you run.',
		path: Path.BILLING_WALLET,
	},
	[WalletSection.Keys]: {
		title: 'Member keys',
		description: 'Members whose passkeys can approve payments.',
		path: Path.BILLING_WALLET_KEYS,
	},
	[WalletSection.Recovery]: {
		title: 'Recovery',
		description: 'How the team gets back in when every passkey is lost.',
		path: Path.BILLING_WALLET_RECOVERY,
	},
	[WalletSection.Activity]: {
		title: 'Wallet activity',
		description: 'Transactions the team wallet sent.',
		path: Path.BILLING_WALLET_ACTIVITY,
	},
};

const WALLET_SECTIONS: ReadonlySet<string> = new Set(
	Object.values(WalletSection)
);

export function isWalletSection(value: string): value is WalletSection {
	return WALLET_SECTIONS.has(value);
}

export function walletSectionHref(section: WalletSection): string {
	return resolvePath(WALLET_SECTION_META[section].path);
}

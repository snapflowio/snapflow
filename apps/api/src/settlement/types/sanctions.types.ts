/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Address } from 'viem';
import type { SanctionedWalletRole } from '../enums/sanctioned-wallet-role.enum';

export interface SdnAddress {
	readonly address: Address;
	readonly sdnEntryUid: number;
	readonly entityName: string;
	readonly currency: string;
}

export interface SdnPublication {
	readonly publishedAt: Date;
	readonly recordCount: number;
	readonly addresses: readonly SdnAddress[];
}

export interface SanctionedWallet {
	readonly organizationId: string;
	readonly role: SanctionedWalletRole;
	readonly address: Address;
}

export interface SanctionsListChanges {
	readonly added: number;
	readonly removed: readonly Address[];
	readonly blocked: readonly SanctionedWallet[];
	readonly delisted: readonly SanctionedWallet[];
}

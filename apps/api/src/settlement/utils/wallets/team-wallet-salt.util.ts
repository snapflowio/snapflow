/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { hexToBigInt, keccak256, stringToBytes } from 'viem';
import { TEAM_WALLET_SALT_LABEL } from '../../constants/team-wallet.constants';

export function teamWalletSaltNonce(organizationId: string): bigint {
	return hexToBigInt(
		keccak256(stringToBytes(`${TEAM_WALLET_SALT_LABEL}${organizationId}`))
	);
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export const TeamWalletOwnerStatus = {
	PENDING_ADD: 'pending_add',
	ACTIVE: 'active',
	PENDING_REMOVAL: 'pending_removal',
	REMOVED: 'removed',
} as const;

export type TeamWalletOwnerStatus =
	(typeof TeamWalletOwnerStatus)[keyof typeof TeamWalletOwnerStatus];

export const teamWalletOwnerStatusSchema = contract(
	'TeamWalletOwnerStatus',
	z.enum(TeamWalletOwnerStatus)
);

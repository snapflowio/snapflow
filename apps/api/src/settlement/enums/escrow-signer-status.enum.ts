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

export const EscrowSignerStatus = {
	ACTIVE: 'active',
	THAWING: 'thawing',
	REVOCABLE: 'revocable',
	REVOKED: 'revoked',
	EXPIRED: 'expired',
} as const;

export type EscrowSignerStatus =
	(typeof EscrowSignerStatus)[keyof typeof EscrowSignerStatus];

export const escrowSignerStatusSchema = contract(
	'EscrowSignerStatus',
	z.enum(EscrowSignerStatus)
);

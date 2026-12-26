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

export const SanctionsRejectionKind = {
	TOP_UP: 'top_up',
	RELAY: 'relay',
	PAYOUT_PIN: 'payout_pin',
	WITHDRAWAL_RELAY: 'withdrawal_relay',
} as const;

export type SanctionsRejectionKind =
	(typeof SanctionsRejectionKind)[keyof typeof SanctionsRejectionKind];

export const sanctionsRejectionKindSchema = contract(
	'SanctionsRejectionKind',
	z.enum(SanctionsRejectionKind)
);

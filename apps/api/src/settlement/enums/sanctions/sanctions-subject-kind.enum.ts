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

export const SanctionsSubjectKind = {
	USER: 'user',
	BILLING_PROFILE: 'billing_profile',
	TEAM_SAFE: 'team_safe',
	PAYER: 'payer',
	HOST_PROFILE: 'host_profile',
	HOST_TAX_PROFILE: 'host_tax_profile',
	PAYOUT_WALLET: 'payout_wallet',
	PAYOUT_PIN: 'payout_pin',
} as const;

export type SanctionsSubjectKind =
	(typeof SanctionsSubjectKind)[keyof typeof SanctionsSubjectKind];

export const sanctionsSubjectKindSchema = contract(
	'SanctionsSubjectKind',
	z.enum(SanctionsSubjectKind)
);

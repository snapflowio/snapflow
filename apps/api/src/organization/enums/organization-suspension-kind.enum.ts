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

export const OrganizationSuspensionKind = {
	MANUAL: 'manual',
	EMAIL_UNVERIFIED: 'email_unverified',
	OWNER_BANNED: 'owner_banned',
	ABUSE: 'abuse',
	PAYMENT_REVIEW: 'payment_review',
	SANCTIONS: 'sanctions',
	CONTRACT_ENDED: 'contract_ended',
} as const;

export type OrganizationSuspensionKind =
	(typeof OrganizationSuspensionKind)[keyof typeof OrganizationSuspensionKind];

export const organizationSuspensionKindSchema = contract(
	'OrganizationSuspensionKind',
	z.enum(OrganizationSuspensionKind)
);

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type * as z from 'zod';
import type { MicroUsd } from '../../common/values/micro-usd.value';
import type {
	quotaTierLimitsSchema,
	quotaTierSchema,
} from '../dto/quota-tier.dto';

export type QuotaTierLimits = z.output<typeof quotaTierLimitsSchema>;

export type QuotaTier = z.output<typeof quotaTierSchema>;

export type QuotaTierLimitKey = keyof QuotaTierLimits;

export interface QuotaTierStanding {
	organizationId: string;
	verifiedEmail: boolean;
	lifetimeDeposits: MicroUsd;
	trailingDeposits: MicroUsd;
}

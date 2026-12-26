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

export const ChargeKind = {
	COMPUTE: 'compute',
	VOLUME: 'volume',
	STORAGE: 'storage',
	PLATFORM_SERVICE: 'platform_service',
} as const;

export type ChargeKind = (typeof ChargeKind)[keyof typeof ChargeKind];

export const chargeKindSchema = contract('ChargeKind', z.enum(ChargeKind));

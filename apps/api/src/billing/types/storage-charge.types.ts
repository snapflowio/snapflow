/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { MicroUsd } from '../../common/values/micro-usd.value';

export interface StorageCharged {
	organizationId: string;
	chargedMicroUsd: MicroUsd;
	at: Date;
}

export interface StorageChargeChannel {
	chargeable(manager: EntityManager, organizationId: string): Promise<boolean>;
	record(manager: EntityManager, charged: StorageCharged): Promise<void>;
}

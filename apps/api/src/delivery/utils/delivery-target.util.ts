/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { DeliveryTarget } from '../entities/delivery-target.entity';
import { DeliveryTargetDisabledReason } from '../enums/delivery-target-disabled-reason.enum';

export function clearDeliveryTargetFailure(target: DeliveryTarget): void {
	target.failingSince = null;
	target.lastError = null;
}

export function setDeliveryTargetEnabled(
	target: DeliveryTarget,
	enabled: boolean,
	now: Date
): void {
	if (target.enabled === enabled) return;
	target.enabled = enabled;
	target.disabledReason = enabled ? null : DeliveryTargetDisabledReason.MANUAL;
	target.disabledAt = enabled ? null : now;
	if (enabled) clearDeliveryTargetFailure(target);
}

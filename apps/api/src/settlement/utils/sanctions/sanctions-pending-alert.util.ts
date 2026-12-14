/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { SanctionsPendingAlertKind } from '../../constants/sanctions.constants';
import { SanctionsPendingAlert } from '../../entities/sanctions-pending-alert.entity';
import type { SanctionedWallet } from '../../types/sanctions.types';

export function queueSanctionsAlerts(
	manager: EntityManager,
	kind: SanctionsPendingAlertKind,
	wallets: readonly SanctionedWallet[]
): void {
	for (const { organizationId, role, address } of wallets) {
		manager.create(SanctionsPendingAlert, {
			kind,
			organizationId,
			role,
			address,
		});
	}
}

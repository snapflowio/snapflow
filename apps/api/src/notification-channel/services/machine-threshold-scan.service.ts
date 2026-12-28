/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import {
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { NotificationEvent } from '@snapflow/schemas/notification-channel/enums/notification-event.enum';
import { MACHINE_HEALTH_STALE_THRESHOLD_MS } from '../../machine/constants/machine.constants';
import { checkMachine } from '../../notification/utils/host-notice-copy.util';
import { MACHINE_THRESHOLD } from '../constants/machine-threshold.constants';
import { NotificationTriggeredEvent } from '../events/notification-triggered.event';
import {
	claimMachineThresholdAlerts,
	type MachineThresholdAlert,
} from '../queries/machine-threshold.query';
import { formatPercent } from '../utils/content/content-format.util';
import {
	enqueueNotification,
	notificationKey,
} from '../utils/notification-outbox.util';

@Injectable()
export class MachineThresholdScanService {
	constructor(private readonly entityManager: EntityManager) {}

	async scan(): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const alerts = await claimMachineThresholdAlerts(
				manager,
				MACHINE_HEALTH_STALE_THRESHOLD_MS / MILLISECONDS_PER_SECOND
			);
			for (const alert of alerts) await notify(manager, alert);
		});
	}
}

function notify(
	manager: EntityManager,
	{
		machineId,
		organizationId,
		machineName,
		metric,
		value,
		limitPercent,
		exceededSince,
	}: MachineThresholdAlert
): Promise<void> {
	const minutes = MACHINE_THRESHOLD.SUSTAINED_SECONDS / SECONDS_PER_MINUTE;
	return enqueueNotification(
		new NotificationTriggeredEvent(
			manager,
			organizationId,
			{
				event: NotificationEvent.SERVER_THRESHOLD,
				machineName,
				type: metric,
				value,
				threshold: limitPercent,
				message: `${metric} usage of ${machineName} has been at or above ${limitPercent}% for ${minutes} minutes. It is ${formatPercent(value)} now.`,
				action: checkMachine(machineId),
			},
			notificationKey(machineId, metric, exceededSince)
		)
	);
}

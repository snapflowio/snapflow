/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type FilterQuery, LockMode, QueryOrder } from '@mikro-orm/core';
import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { NotificationEvent } from '@snapflow/schemas/notification-channel/enums/notification-event.enum';
import { settleSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { addDays, millisecondsBetween } from '../../common/utils/time.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { DASHBOARD_NOTICE_PATH } from '../../notification/constants/notice.constants';
import { NotificationTriggeredEvent } from '../../notification-channel/events/notification-triggered.event';
import type { NotificationPayload } from '../../notification-channel/schemas/notification-payload.schema';
import { dashboardLink } from '../../notification-channel/utils/notification-link.util';
import {
	enqueueNotification,
	notificationKey,
} from '../../notification-channel/utils/notification-outbox.util';
import {
	type NotificationServiceFields,
	notificationServiceFields,
} from '../../notification-channel/utils/notification-service-fields.util';
import { VOLUME_BACKUP_ALERT } from '../constants/volume-backup.constants';
import { Volume } from '../entities/volume.entity';
import { VolumeState } from '../enums/volume-state.enum';
import { volumeAlertSubject } from '../queries/volume-alert-subject.query';

type VolumeFilter = FilterQuery<Volume>;

function failingFilter(now: Date): VolumeFilter {
	return {
		state: VolumeState.READY,
		organizationId: { $ne: null },
		backupEnabled: true,
		backupFailingSince: {
			$lte: addDays(now, -VOLUME_BACKUP_ALERT.FAILING_DAYS),
		},
		$or: [
			{ backupFailureNotifiedAt: null },
			{
				backupFailureNotifiedAt: {
					$lte: addDays(now, -VOLUME_BACKUP_ALERT.REMINDER_DAYS),
				},
			},
		],
	};
}

const RECOVERED_FILTER: VolumeFilter = {
	state: VolumeState.READY,
	organizationId: { $ne: null },
	backupFailingSince: null,
	backupFailureNotifiedAt: { $ne: null },
};

function failurePayload(
	fields: NotificationServiceFields,
	{ lastBackupAt, backupFailingSince }: Volume,
	now: Date
): NotificationPayload {
	const since = lastBackupAt ?? backupFailingSince ?? now;
	return {
		event: NotificationEvent.BACKUP_MISSING,
		...fields,
		backupName: VOLUME_BACKUP_ALERT.BACKUP_NAME,
		days: Math.max(
			VOLUME_BACKUP_ALERT.FAILING_DAYS,
			Math.floor(millisecondsBetween(since, now) / MILLISECONDS_PER_DAY)
		),
		lastSucceededAt: lastBackupAt?.toISOString() ?? null,
	};
}

function recoveryPayload(
	{ projectName, applicationName, applicationType }: NotificationServiceFields,
	{ name }: Volume
): NotificationPayload {
	return {
		event: NotificationEvent.VOLUME_BACKUP,
		projectName,
		applicationName,
		serviceType: applicationType,
		volumeName: name,
		backupSize: null,
		succeeded: true,
		errorMessage: null,
	};
}

@Injectable()
export class VolumeBackupAlertManager {
	private readonly logger = new Logger(VolumeBackupAlertManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async alertFailingBackups(): Promise<void> {
		const now = await databaseNow(this.entityManager);
		await this.notifyEach(failingFilter(now), now, {
			payload: failurePayload,
			notifiedAt: now,
		});
		await this.notifyEach(RECOVERED_FILTER, now, {
			payload: recoveryPayload,
			notifiedAt: null,
		});
	}

	private async notifyEach(
		due: VolumeFilter,
		now: Date,
		alert: {
			payload: (
				fields: NotificationServiceFields,
				volume: Volume,
				now: Date
			) => NotificationPayload;
			notifiedAt: Date | null;
		}
	): Promise<void> {
		const volumes = await this.entityManager.fork().find(Volume, due, {
			fields: ['id'],
			orderBy: { updatedAt: QueryOrder.ASC },
			limit: VOLUME_BACKUP_ALERT.BATCH_SIZE,
		});
		await settleSequentially(volumes, async ({ id }) => {
			try {
				await this.entityManager.fork().transactional(async (manager) => {
					const volume = await manager.findOne(
						Volume,
						{ $and: [{ id }, due] },
						{ lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE }
					);
					if (!volume?.organizationId) return;
					volume.backupFailureNotifiedAt = alert.notifiedAt;
					const fields = await this.subject(
						manager,
						volume,
						volume.organizationId
					);
					if (!fields) return;
					await enqueueNotification(
						new NotificationTriggeredEvent(
							manager,
							volume.organizationId,
							alert.payload(fields, volume, now),
							notificationKey(id, now.toISOString())
						)
					);
				});
			} catch (error) {
				this.logger.error(
					`Could not report the backup state of volume ${id}: ${errorMessage(error)}`
				);
			}
		});
	}

	private async subject(
		manager: EntityManager,
		{ id, name, serviceId }: Volume,
		organizationId: string
	): Promise<NotificationServiceFields | null> {
		const dashboardUrl = this.config.get('dashboardUrl');
		const service =
			serviceId &&
			(await notificationServiceFields(manager, {
				dashboardUrl,
				organizationId,
				serviceId,
				tab: VOLUME_BACKUP_ALERT.SERVICE_TAB,
			}));
		if (service) return service;
		const owner = await volumeAlertSubject(manager, id);
		return (
			owner && {
				projectName: owner.projectName,
				applicationName: name,
				applicationType: VOLUME_BACKUP_ALERT.SUBJECT_TYPE,
				environmentName:
					owner.environmentName ?? VOLUME_BACKUP_ALERT.NO_ENVIRONMENT,
				link: dashboardLink(dashboardUrl, organizationId, {
					label: name,
					path: DASHBOARD_NOTICE_PATH.VOLUMES,
				}),
			}
		);
	}
}

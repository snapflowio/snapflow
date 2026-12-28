/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { wrap } from '@mikro-orm/core';
import { Injectable } from '@nestjs/common';
import { planRecurringBackup } from '../../backup/utils/recurring-backup.util';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { ServiceEvents } from '../../service/constants/service-events.constants';
import type { ServiceDuplicatedEvent } from '../../service/events/service-duplicated.event';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../../service/services/configuration/service-secret-cipher.service';
import { buildAppName } from '../../service/utils/naming/app-name.util';
import { SERVICE_BACKUP_APP_NAME_BASE } from '../constants/service-backup.constants';
import { ServiceBackup } from '../entities/service-backup.entity';

@Injectable()
export class ServiceBackupServiceDuplicatedListener {
	constructor(private readonly cipher: ServiceSecretCipher) {}

	@OnAsyncEvent({ event: ServiceEvents.DUPLICATED })
	async handleServiceDuplicated({
		manager,
		source,
		copy,
	}: ServiceDuplicatedEvent): Promise<void> {
		const backups = await manager.find(ServiceBackup, { serviceId: source.id });
		for (const backup of backups) {
			const { createdAt, updatedAt, ...settings } = wrap(backup).toObject();
			const duplicate = Object.assign(new ServiceBackup(), settings, {
				id: randomUUID(),
				serviceId: copy.id,
				appName: buildAppName(SERVICE_BACKUP_APP_NAME_BASE),
				lastSucceededAt: null,
				pruneAt: null,
			});
			duplicate.encryptedDatabasePassword = this.cipher.reseal(
				ServiceSecretField.BACKUP_DATABASE_PASSWORD,
				backup,
				duplicate,
				backup.encryptedDatabasePassword
			);
			await planRecurringBackup(manager, duplicate);
			manager.persist(duplicate);
		}
		await manager.flush();
	}
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import {
	type NotificationChannelConfig,
	notificationChannelConfigSchema,
} from '@snapflow/schemas/notification-channel/schemas/notification-channel-config.schema';
import { ENCRYPTED_RECORD_KIND } from '../../infra/encryption/constants/encryption.constants';
import type { EncryptionContext } from '../../infra/encryption/schemas/encryption.schema';
import { EnvelopeEncryptionService } from '../../infra/encryption/services/envelope-encryption.service';
import {
	openText,
	sealText,
} from '../../infra/encryption/utils/sealed-text.util';
import type { NotificationChannel } from '../entities/notification-channel.entity';

type SealedChannel = Pick<NotificationChannel, 'id' | 'organizationId'>;

@Injectable()
export class NotificationChannelCipher {
	constructor(private readonly encryption: EnvelopeEncryptionService) {}

	seal(channel: SealedChannel, config: NotificationChannelConfig): string {
		const sealed = sealText(
			this.encryption,
			JSON.stringify(config),
			this.context(channel)
		);
		if (sealed === null) {
			throw new Error('A notification channel config cannot be empty');
		}
		return sealed;
	}

	open(channel: NotificationChannel): NotificationChannelConfig {
		return notificationChannelConfigSchema.parse(
			JSON.parse(
				openText(
					this.encryption,
					channel.encryptedConfig,
					this.context(channel)
				)
			)
		);
	}

	private context(channel: SealedChannel): EncryptionContext {
		return {
			recordKind: ENCRYPTED_RECORD_KIND.NOTIFICATION_CHANNEL_CONFIG,
			organizationId: channel.organizationId,
			recordId: channel.id,
		};
	}
}

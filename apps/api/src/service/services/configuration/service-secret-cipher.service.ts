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
	ENCRYPTED_RECORD_KIND,
	type EncryptedRecordKind,
} from '../../../infra/encryption/constants/encryption.constants';
import { EnvelopeEncryptionService } from '../../../infra/encryption/services/envelope-encryption.service';
import {
	openText,
	sealText,
} from '../../../infra/encryption/utils/sealed-text.util';
import type { Service } from '../../entities/service.entity';

export const ServiceSecretField = {
	ENV: ENCRYPTED_RECORD_KIND.SERVICE_ENV,
	BUILD_ARGS: ENCRYPTED_RECORD_KIND.SERVICE_BUILD_ARGS,
	BUILD_SECRETS: ENCRYPTED_RECORD_KIND.SERVICE_BUILD_SECRETS,
	PREVIEW_ENV: ENCRYPTED_RECORD_KIND.SERVICE_PREVIEW_ENV,
	PREVIEW_BUILD_ARGS: ENCRYPTED_RECORD_KIND.SERVICE_PREVIEW_BUILD_ARGS,
	PREVIEW_BUILD_SECRETS: ENCRYPTED_RECORD_KIND.SERVICE_PREVIEW_BUILD_SECRETS,
	REGISTRY_PASSWORD: ENCRYPTED_RECORD_KIND.SERVICE_REGISTRY_PASSWORD,
	DATABASE_PASSWORD: ENCRYPTED_RECORD_KIND.SERVICE_DATABASE_PASSWORD,
	DATABASE_ROOT_PASSWORD: ENCRYPTED_RECORD_KIND.SERVICE_DATABASE_ROOT_PASSWORD,
	DATABASE_PENDING_PASSWORD:
		ENCRYPTED_RECORD_KIND.SERVICE_DATABASE_PENDING_PASSWORD,
	DATABASE_TLS_KEY: ENCRYPTED_RECORD_KIND.SERVICE_DATABASE_TLS_KEY,
	COMPOSE_FILE: ENCRYPTED_RECORD_KIND.SERVICE_COMPOSE_FILE,
	COMPOSE_NORMALIZED: ENCRYPTED_RECORD_KIND.SERVICE_COMPOSE_NORMALIZED,
	DEPLOYED_CONFIG: ENCRYPTED_RECORD_KIND.SERVICE_DEPLOYED_CONFIG,
	ROLLOUT_RELEASE: ENCRYPTED_RECORD_KIND.SERVICE_ROLLOUT_RELEASE,
	ROLLOUT_PREVIOUS: ENCRYPTED_RECORD_KIND.SERVICE_ROLLOUT_PREVIOUS,
	MOUNT_CONTENT: ENCRYPTED_RECORD_KIND.SERVICE_MOUNT_CONTENT,
	PATCH_CONTENT: ENCRYPTED_RECORD_KIND.SERVICE_PATCH_CONTENT,
	BACKUP_DATABASE_PASSWORD:
		ENCRYPTED_RECORD_KIND.SERVICE_BACKUP_DATABASE_PASSWORD,
} as const satisfies Record<string, EncryptedRecordKind>;

export type ServiceSecretField =
	(typeof ServiceSecretField)[keyof typeof ServiceSecretField];

type SealedService = Pick<Service, 'id' | 'organizationId'>;

@Injectable()
export class ServiceSecretCipher {
	constructor(private readonly encryption: EnvelopeEncryptionService) {}

	seal(
		service: SealedService,
		field: ServiceSecretField,
		value: string
	): string | null {
		return sealText(this.encryption, value, this.context(service, field));
	}

	open(
		service: SealedService,
		field: ServiceSecretField,
		envelope: string | null
	): string {
		return openText(this.encryption, envelope, this.context(service, field));
	}

	reseal(
		field: ServiceSecretField,
		from: SealedService,
		to: SealedService,
		envelope: string | null
	): string | null {
		return this.seal(to, field, this.open(from, field, envelope));
	}

	private context(service: SealedService, field: ServiceSecretField) {
		return {
			recordKind: field,
			organizationId: service.organizationId,
			recordId: service.id,
		};
	}
}

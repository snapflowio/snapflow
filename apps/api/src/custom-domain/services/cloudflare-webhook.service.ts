/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { CloudflareErrorCode } from '../../cloudflare/enums/cloudflare-error-code.enum';
import { CloudflareZoneService } from '../../cloudflare/services/cloudflare-zone.service';
import { apiError } from '../../common/utils/error/api-error.util';
import { secretsEqual } from '../../common/utils/secret-comparison.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { CustomDomain } from '../../networking/entities/custom-domain.entity';
import type { CloudflareCustomHostnameWebhookDto } from '../dto/cloudflare-webhook.dto';

@Injectable()
export class CloudflareWebhookService {
	private readonly secret: string | undefined;

	constructor(
		private readonly entityManager: EntityManager,
		private readonly zone: CloudflareZoneService,
		config: TypedConfigService
	) {
		this.secret = config.get('cloudflareIngress.webhookSecret');
	}

	async accept(
		providedSecret: string | undefined,
		payload: CloudflareCustomHostnameWebhookDto
	): Promise<void> {
		if (
			!this.secret ||
			!providedSecret ||
			!secretsEqual(this.secret, providedSecret)
		) {
			throw new UnauthorizedException(
				apiError(
					CloudflareErrorCode.WEBHOOK_UNAUTHORIZED,
					'The webhook secret is missing or wrong. Send the configured webhook secret.'
				)
			);
		}
		const payloadZoneId = payload.metadata?.zone?.id?.trim();
		if (
			payloadZoneId &&
			payloadZoneId !== (await this.zone.connection()).zoneId
		) {
			throw new UnauthorizedException(
				apiError(
					CloudflareErrorCode.WEBHOOK_UNAUTHORIZED,
					'The webhook belongs to another Cloudflare zone. Send webhooks only from the platform zone.'
				)
			);
		}
		const providerId = payload.data?.id?.trim();
		const hostname = payload.data?.hostname
			?.trim()
			.toLowerCase()
			.replace(/\.$/, '');
		if (!providerId && !hostname) return;
		const matches: FilterQuery<CustomDomain>[] = [
			...(providerId ? [{ providerId }] : []),
			...(hostname ? [{ hostname }] : []),
		];
		await this.entityManager.nativeUpdate(
			CustomDomain,
			{ $or: matches },
			{ lastSynchronizedAt: null }
		);
	}
}

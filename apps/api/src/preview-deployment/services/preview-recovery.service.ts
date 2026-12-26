/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { errorMessage } from '../../common/utils/error/error.util';
import { SettingsService } from '../../settings/services/settings.service';
import { lostPreviews } from '../queries/lost-preview.query';
import { PreviewDeploymentService } from './preview-deployment.service';

@Injectable()
export class PreviewRecoveryService {
	private readonly logger = new Logger(PreviewRecoveryService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly settings: SettingsService,
		private readonly previews: PreviewDeploymentService
	) {}

	async sweep(): Promise<void> {
		await RequestContext.create(this.entityManager, () => this.recover());
	}

	private async recover(): Promise<void> {
		const { drainingForce } = await this.settings.get();
		const previews = await lostPreviews(
			this.entityManager.fork(),
			drainingForce
		);
		for (const { organizationId, id } of previews) {
			try {
				await this.previews.recover(organizationId, id);
			} catch (error) {
				this.logger.warn(
					`Could not recover preview ${id}: ${errorMessage(error)}`
				);
			}
		}
	}
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import type { TemplateVersion } from '../entities/template-version.entity';
import { TemplateErrorCode } from '../enums/template-error-code.enum';
import { TemplateConflictException } from '../exceptions/template-conflict.exception';
import { TemplateCatalogService } from './template-catalog.service';

@Injectable()
export class TemplateDeployVersionService {
	constructor(private readonly catalog: TemplateCatalogService) {}

	async select(
		templateId: string,
		versionKey: string | undefined
	): Promise<TemplateVersion> {
		const { deployable, availability } = await this.catalog.resolve(templateId);
		if (!deployable || !availability.available) {
			throw new TemplateConflictException(
				TemplateErrorCode.UNAVAILABLE,
				`Template ${templateId} cannot be deployed now (${availability.reasons.join(', ')}). Check its availability on the template page.`
			);
		}
		if (versionKey !== undefined && versionKey !== deployable.versionKey) {
			throw new TemplateConflictException(
				TemplateErrorCode.DEPLOYMENT_VERSION_CHANGED,
				`The newest version is now ${deployable.versionKey}. Review it, then deploy again.`
			);
		}
		return deployable;
	}
}

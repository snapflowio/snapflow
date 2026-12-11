/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AdminCredentialService } from '../../auth/services/admin-credential.service';
import { AccessDeniedException } from '../../common/exceptions/access-denied.exception';
import { SettingsService } from '../../settings/services/settings.service';
import { TEMPLATE_CANARY_PERMISSIONS } from '../constants/template-deployment.constants';
import type { TemplateVersion } from '../entities/template-version.entity';
import { TemplateErrorCode } from '../enums/template-error-code.enum';
import { TemplateConflictException } from '../exceptions/template-conflict.exception';
import { templateAvailability } from '../utils/template-availability.util';
import { TemplateCatalogService } from './template-catalog.service';
import { TemplateVersionService } from './template-version.service';

export interface TemplateSelectedVersion {
	readonly version: TemplateVersion;
	readonly deployableVersionKey: string | null;
}

function unavailable(
	templateId: string,
	reasons: readonly string[]
): TemplateConflictException {
	return new TemplateConflictException(
		TemplateErrorCode.UNAVAILABLE,
		`Template ${templateId} cannot be deployed now (${reasons.join(', ')}). Check its availability on the template page.`
	);
}

@Injectable()
export class TemplateDeployVersionService {
	constructor(
		private readonly catalog: TemplateCatalogService,
		private readonly versions: TemplateVersionService,
		private readonly adminCredentials: AdminCredentialService,
		private readonly settings: SettingsService
	) {}

	async select(
		templateId: string,
		versionKey: string | undefined,
		httpRequest: Request
	): Promise<TemplateSelectedVersion> {
		const resolution = await this.catalog.resolve(templateId);
		const deployable = resolution.deployable;
		if (versionKey === undefined || versionKey === deployable?.versionKey) {
			if (!deployable || !resolution.availability.available) {
				throw unavailable(templateId, resolution.availability.reasons);
			}
			return {
				version: deployable,
				deployableVersionKey: deployable.versionKey,
			};
		}
		if (
			!(await this.adminCredentials.actsAsAdmin(
				httpRequest,
				TEMPLATE_CANARY_PERMISSIONS
			))
		) {
			throw new AccessDeniedException();
		}
		const version = await this.versions.getVersion({ templateId, versionKey });
		const { publicIngressEnabled } = await this.settings.get();
		const availability = templateAvailability({
			current: resolution.entry.manifest,
			presented: version.manifest,
			deployable: true,
			publicIngressEnabled,
		});
		if (!availability.available) {
			throw unavailable(templateId, availability.reasons);
		}
		return { version, deployableVersionKey: deployable?.versionKey ?? null };
	}
}

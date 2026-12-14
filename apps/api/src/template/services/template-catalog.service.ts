/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { templateManifestEnvNames } from '@snapflow/schemas/template/utils/template-env-variable.util';
import { API_GLOBAL_PREFIX } from '../../common/constants/api-path.constants';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { PublicPortReservationService } from '../../networking/services/exposure/public-port-reservation.service';
import { SettingsService } from '../../settings/services/settings.service';
import { TEMPLATE_ICON } from '../constants/template.constants';
import type { TemplateDto } from '../dto/template.dto';
import type { TemplateVersion } from '../entities/template-version.entity';
import { TemplateNotFoundException } from '../exceptions/template-not-found.exception';
import {
	type TemplateAvailabilityStatus,
	templateAvailability,
} from '../utils/template-availability.util';
import {
	findTemplateCatalogEntry,
	TEMPLATE_CATALOG,
	type TemplateCatalogEntry,
} from '../utils/template-catalog.util';
import { templateExposureSummaries } from '../utils/template-exposure-summary.util';
import { TemplateVersionService } from './template-version.service';

export interface TemplateResolution {
	readonly entry: TemplateCatalogEntry;
	readonly version: TemplateVersion;
	readonly availability: TemplateAvailabilityStatus;
}

@Injectable()
export class TemplateCatalogService {
	private readonly apiOrigin: string;

	constructor(
		private readonly versions: TemplateVersionService,
		private readonly settings: SettingsService,
		private readonly reservations: PublicPortReservationService,
		config: TypedConfigService
	) {
		this.apiOrigin =
			config.get('apiUrl') ?? `http://localhost:${config.getOrThrow('port')}`;
	}

	async list(): Promise<TemplateDto[]> {
		const [versions, { publicIngressEnabled }] = await Promise.all([
			this.versions.findCurrentVersions(),
			this.settings.get(),
		]);
		return TEMPLATE_CATALOG.flatMap((entry) => {
			const version = versions.find(
				({ templateId }) => templateId === entry.id
			);
			return version
				? [this.toDto(this.describe(entry, version, publicIngressEnabled))]
				: [];
		});
	}

	async get(templateId: string): Promise<TemplateDto> {
		return this.toDto(await this.resolve(templateId));
	}

	async resolve(templateId: string): Promise<TemplateResolution> {
		const entry = this.entry(templateId);
		const [version, { publicIngressEnabled }] = await Promise.all([
			this.versions.findCurrentVersion(entry),
			this.settings.get(),
		]);
		return this.describe(entry, version, publicIngressEnabled);
	}

	iconSvg(templateId: string): string {
		return this.entry(templateId).iconSvg;
	}

	private entry(templateId: string): TemplateCatalogEntry {
		const entry = findTemplateCatalogEntry(templateId);
		if (!entry) throw new TemplateNotFoundException(templateId);
		return entry;
	}

	private describe(
		entry: TemplateCatalogEntry,
		version: TemplateVersion,
		publicIngressEnabled: boolean
	): TemplateResolution {
		return {
			entry,
			version,
			availability: templateAvailability({
				manifest: version.manifest,
				publicIngressEnabled,
			}),
		};
	}

	private toDto({
		entry,
		version,
		availability,
	}: TemplateResolution): TemplateDto {
		const { manifest } = version;
		return {
			id: entry.id,
			appVersion: manifest.version.app,
			versionKey: version.versionKey,
			presentation: manifest.presentation,
			licences: manifest.licences,
			resources: manifest.resources,
			inputs: manifest.inputs,
			volumes: manifest.volumes,
			exposures: templateExposureSummaries(manifest),
			envNames: templateManifestEnvNames(manifest),
			publicPortRanges: {
				tcp: [...this.reservations.reservedRanges.tcp],
				udp: [...this.reservations.reservedRanges.udp],
			},
			console: manifest.workload.console ?? null,
			availability,
			iconUrl: new URL(
				`/${API_GLOBAL_PREFIX}/templates/${entry.id}/${TEMPLATE_ICON.fileName}`,
				this.apiOrigin
			).toString(),
		};
	}
}

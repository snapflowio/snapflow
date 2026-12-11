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
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type {
	AdminTemplateDto,
	AdminTemplateVersionDto,
} from '../dto/admin-template.dto';
import type { TemplateVersion } from '../entities/template-version.entity';
import {
	findTemplateVersionSnapshotStates,
	type TemplateVersionKey,
} from '../queries/template-version.query';
import { findTemplateCatalogEntry } from '../utils/template-catalog.util';
import {
	type TemplateVerification,
	TemplateVersionService,
} from './template-version.service';

function versionId({ templateId, versionKey }: TemplateVersionKey): string {
	return JSON.stringify([templateId, versionKey]);
}

@Injectable()
export class TemplateAdminService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly versions: TemplateVersionService
	) {}

	async list(): Promise<AdminTemplateDto[]> {
		const [rows, snapshotStates, deployableKeys] = await Promise.all([
			this.versions.listVersions(),
			findTemplateVersionSnapshotStates(this.entityManager),
			this.versions.deployableVersionKeys(),
		]);
		const states = new Map(
			snapshotStates.map((row) => [versionId(row), row.snapshotState])
		);
		const byTemplate = new Map<string, TemplateVersion[]>();
		for (const row of rows) {
			byTemplate.set(row.templateId, [
				...(byTemplate.get(row.templateId) ?? []),
				row,
			]);
		}
		return [...byTemplate].map(([templateId, versions]) => {
			const entry = findTemplateCatalogEntry(templateId);
			const deployableVersionKey = deployableKeys.get(templateId) ?? null;
			return {
				id: templateId,
				name: (entry?.manifest ?? versions[0].manifest).presentation.name,
				inCatalog: entry !== undefined,
				deployableVersionKey,
				versions: versions.map((version) =>
					this.toVersionDto(version, {
						snapshotState: states.get(versionId(version)) ?? null,
						current: entry?.versionKey === version.versionKey,
						deployable: deployableVersionKey === version.versionKey,
					})
				),
			};
		});
	}

	async recordVerification(
		key: TemplateVersionKey,
		verification: TemplateVerification
	): Promise<AdminTemplateVersionDto> {
		const version = await this.versions.recordVerification(key, verification);
		const [states, deployableKeys] = await Promise.all([
			findTemplateVersionSnapshotStates(this.entityManager),
			this.versions.deployableVersionKeys(),
		]);
		return this.toVersionDto(version, {
			snapshotState:
				states.find((row) => versionId(row) === versionId(key))
					?.snapshotState ?? null,
			current:
				findTemplateCatalogEntry(key.templateId)?.versionKey === key.versionKey,
			deployable: deployableKeys.get(key.templateId) === key.versionKey,
		});
	}

	private toVersionDto(
		version: TemplateVersion,
		state: Pick<
			AdminTemplateVersionDto,
			'snapshotState' | 'current' | 'deployable'
		>
	): AdminTemplateVersionDto {
		return {
			versionKey: version.versionKey,
			appVersion: version.manifest.version.app,
			manifest: version.manifest,
			imageReference: version.imageReference,
			snapshotName: version.snapshotName,
			verifiedAt: toIsoStringOrNull(version.verifiedAt),
			verificationRunId: version.verificationRunId,
			createdAt: version.createdAt.toISOString(),
			...state,
		};
	}
}

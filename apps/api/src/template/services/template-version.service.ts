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
import { TypedConfigService } from '../../config/services/typed-config.service';
import { TemplateVersion } from '../entities/template-version.entity';
import { TemplateVersionNotFoundException } from '../exceptions/template-version-not-found.exception';
import {
	insertMissingTemplateVersions,
	type TemplateVersionKey,
} from '../queries/template-version.query';
import {
	findTemplateCatalogEntry,
	TEMPLATE_CATALOG,
	type TemplateCatalogEntry,
} from '../utils/template-catalog.util';
import { templateVersionInsert } from '../utils/template-version.util';

@Injectable()
export class TemplateVersionService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService
	) {}

	currentVersionKey(templateId: string): string | null {
		return findTemplateCatalogEntry(templateId)?.versionKey ?? null;
	}

	async syncCatalog(): Promise<void> {
		const imageRepository = this.config.getOrThrow('templates.imageRepository');
		await insertMissingTemplateVersions(
			this.entityManager,
			TEMPLATE_CATALOG.map((entry) =>
				templateVersionInsert(entry, imageRepository)
			)
		);
	}

	async findCurrentVersions(): Promise<TemplateVersion[]> {
		const keys = TEMPLATE_CATALOG.map(({ id, versionKey }) => ({
			templateId: id,
			versionKey,
		}));
		const versions = await this.findVersions(keys);
		if (versions.length === keys.length) return versions;
		await this.syncCatalog();
		return this.findVersions(keys);
	}

	async findCurrentVersion(
		entry: Pick<TemplateCatalogEntry, 'id' | 'versionKey'>
	): Promise<TemplateVersion> {
		const key = { templateId: entry.id, versionKey: entry.versionKey };
		const version = await this.entityManager.findOne(TemplateVersion, key);
		if (version) return version;
		await this.syncCatalog();
		return this.getVersion(key);
	}

	private findVersions(
		keys: readonly TemplateVersionKey[]
	): Promise<TemplateVersion[]> {
		if (keys.length === 0) return Promise.resolve([]);
		return this.entityManager.find(TemplateVersion, { $or: [...keys] });
	}

	async getVersion(key: TemplateVersionKey): Promise<TemplateVersion> {
		const version = await this.entityManager.findOne(TemplateVersion, key);
		if (!version) {
			throw new TemplateVersionNotFoundException(
				key.templateId,
				key.versionKey
			);
		}
		return version;
	}
}

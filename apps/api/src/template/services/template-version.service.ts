/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { TemplateVersion } from '../entities/template-version.entity';
import { TemplateVersionNotFoundException } from '../exceptions/template-version-not-found.exception';
import {
	findDeployableTemplateVersions,
	insertMissingTemplateVersions,
	type TemplateVersionKey,
} from '../queries/template-version.query';
import { TEMPLATE_CATALOG } from '../utils/template-catalog.util';
import { templateVersionInsert } from '../utils/template-version.util';

export interface TemplateVerification {
	readonly runId: string;
	readonly verifiedAt: Date;
}

@Injectable()
export class TemplateVersionService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService
	) {}

	currentVersionKeys(): TemplateVersionKey[] {
		return TEMPLATE_CATALOG.map(({ id, versionKey }) => ({
			templateId: id,
			versionKey,
		}));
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

	findCurrentVersions(): Promise<TemplateVersion[]> {
		return this.findVersions(this.currentVersionKeys());
	}

	findVersions(
		keys: readonly TemplateVersionKey[]
	): Promise<TemplateVersion[]> {
		if (keys.length === 0) return Promise.resolve([]);
		return this.entityManager.find(TemplateVersion, { $or: [...keys] });
	}

	async deployableVersionKeys(): Promise<ReadonlyMap<string, string>> {
		const rows = await findDeployableTemplateVersions(this.entityManager);
		return new Map(rows.map((row) => [row.templateId, row.versionKey]));
	}

	async findDeployableVersion(
		templateId: string
	): Promise<TemplateVersion | null> {
		const versionKey = (await this.deployableVersionKeys()).get(templateId);
		return versionKey === undefined
			? null
			: this.entityManager.findOne(TemplateVersion, {
					templateId,
					versionKey,
				});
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

	listVersions(): Promise<TemplateVersion[]> {
		return this.entityManager.find(
			TemplateVersion,
			{},
			{ orderBy: { templateId: QueryOrder.ASC, createdAt: QueryOrder.DESC } }
		);
	}

	async recordVerification(
		key: TemplateVersionKey,
		verification: TemplateVerification
	): Promise<TemplateVersion> {
		const version = await this.getVersion(key);
		version.verifiedAt = verification.verifiedAt;
		version.verificationRunId = verification.runId;
		await this.entityManager.flush();
		return version;
	}
}

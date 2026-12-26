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
import { TemplateBookmark } from '../entities/template-bookmark.entity';
import { TemplateCatalogService } from './template-catalog.service';

@Injectable()
export class TemplateBookmarkService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly catalog: TemplateCatalogService
	) {}

	async templateIds(userId: string): Promise<ReadonlySet<string>> {
		const bookmarks = await this.entityManager.find(
			TemplateBookmark,
			{ userId },
			{ fields: ['templateId'] }
		);
		return new Set(bookmarks.map(({ templateId }) => templateId));
	}

	async isBookmarked(userId: string, templateId: string): Promise<boolean> {
		return (
			(await this.entityManager.count(TemplateBookmark, {
				userId,
				templateId,
			})) > 0
		);
	}

	async add(userId: string, templateId: string): Promise<void> {
		this.catalog.require(templateId);
		await this.entityManager.upsert(
			TemplateBookmark,
			{ userId, templateId },
			{ onConflictAction: 'ignore' }
		);
	}

	async remove(userId: string, templateId: string): Promise<void> {
		this.catalog.require(templateId);
		await this.entityManager.nativeDelete(TemplateBookmark, {
			userId,
			templateId,
		});
	}
}

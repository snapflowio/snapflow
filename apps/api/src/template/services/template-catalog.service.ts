/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, type OnModuleInit, StreamableFile } from '@nestjs/common';
import { BLUEPRINTS_DIRECTORY_NAME, loadCatalog } from '@snapflow/templates';
import type { TemplateTagDto } from '../dto/template.dto';
import { TemplateLogoVariant } from '../enums/template-logo-variant.enum';
import { TEMPLATE_ERRORS } from '../exceptions/template.exception';
import type { CatalogTemplate } from '../types/template-catalog.types';
import { catalogTemplate, type LogoFile } from '../utils/template-entry.util';
import {
	compareTemplates,
	type TemplateSearch,
	templateMatches,
} from '../utils/template-search.util';

@Injectable()
export class TemplateCatalogService implements OnModuleInit {
	private templates: ReadonlyMap<string, CatalogTemplate> = new Map();
	private tagCounts: readonly TemplateTagDto[] = [];

	async onModuleInit(): Promise<void> {
		const blueprints = await loadCatalog(
			join(import.meta.dirname, BLUEPRINTS_DIRECTORY_NAME)
		);
		const entries = await Promise.all(
			blueprints.map(async (blueprint) =>
				catalogTemplate(
					blueprint,
					await readLogo(blueprint.logoPath),
					blueprint.logoDarkPath ? await readLogo(blueprint.logoDarkPath) : null
				)
			)
		);
		this.templates = new Map(
			entries.map((entry) => [entry.blueprint.meta.id, entry])
		);
		this.tagCounts = countTags(entries);
	}

	list(search: TemplateSearch): CatalogTemplate[] {
		return [...this.templates.values()]
			.filter((template) => templateMatches(template, search))
			.sort(compareTemplates(search.text));
	}

	tags(): readonly TemplateTagDto[] {
		return this.tagCounts;
	}

	require(templateId: string): CatalogTemplate {
		const template = this.templates.get(templateId);
		if (!template) throw TEMPLATE_ERRORS.notFound();
		return template;
	}

	logo(templateId: string, variant: TemplateLogoVariant): StreamableFile {
		const template = this.require(templateId);
		const logo =
			variant === TemplateLogoVariant.DARK ? template.logoDark : template.logo;
		if (!logo) throw TEMPLATE_ERRORS.logoNotFound();
		return new StreamableFile(createReadStream(logo.path), {
			type: logo.contentType,
		});
	}
}

async function readLogo(path: string): Promise<LogoFile> {
	return { path, data: await readFile(path) };
}

function countTags(templates: readonly CatalogTemplate[]): TemplateTagDto[] {
	const counts = new Map<string, number>();
	for (const { blueprint } of templates) {
		for (const tag of blueprint.meta.tags) {
			counts.set(tag, (counts.get(tag) ?? 0) + 1);
		}
	}
	return [...counts]
		.map(([name, templateCount]) => ({ name, templateCount }))
		.sort((left, right) => left.name.localeCompare(right.name));
}

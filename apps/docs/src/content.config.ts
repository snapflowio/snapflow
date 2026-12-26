/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { defineCollection } from 'astro:content';
import { docsLoader, i18nLoader } from '@astrojs/starlight/loaders';
import { docsSchema, i18nSchema } from '@astrojs/starlight/schema';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { CHANGELOG_AREAS } from './config/changelog';
import { AUDIENCES, PAGE_STATUSES, PAGE_TYPES } from './config/page-types';

const pageFields = z.object({
	type: z.enum(PAGE_TYPES).optional(),
	audience: z.enum(AUDIENCES).optional(),
	sources: z.array(z.string()).optional(),
	status: z.enum(PAGE_STATUSES).optional(),
});

const uiStrings = z
	.object({
		'pageActions.copy': z.string(),
		'pageActions.copied': z.string(),
		'pageActions.copyFailed': z.string(),
		'pageActions.more': z.string(),
		'pageActions.viewMarkdown': z.string(),
		'pageActions.openInChatGpt': z.string(),
		'pageActions.openInClaude': z.string(),
		'pageActions.assistantPrompt': z.string(),
	})
	.partial();

const changelogEntry = z.object({
	title: z.string(),
	date: z.coerce.date().optional(),
	areas: z.array(z.enum(CHANGELOG_AREAS)).nonempty(),
	breaking: z.boolean().default(false),
});

export const collections = {
	docs: defineCollection({
		loader: docsLoader(),
		schema: docsSchema({ extend: pageFields }),
	}),
	i18n: defineCollection({
		loader: i18nLoader(),
		schema: i18nSchema({ extend: uiStrings }),
	}),
	changelog: defineCollection({
		loader: glob({ pattern: '*.md', base: './src/content/changelog' }),
		schema: changelogEntry,
	}),
};

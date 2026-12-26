/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	queryArray,
	queryBoolean,
	searchQuery,
} from '@snapflow/schemas/common/fields/query.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { createServiceShape } from '../../service/dto/service-settings.dto';
import { TEMPLATE_LOGO } from '../constants/template.constants';
import { TemplateLogoVariant } from '../enums/template-logo-variant.enum';
import type { CatalogTemplate } from '../types/template-catalog.types';

export const listTemplatesQuerySchema = z.strictObject({
	search: searchQuery(
		'Text to find in the name, description or tags of a template'
	),
	tags: queryArray(z.string().nonempty()).meta({
		description: 'Only templates with at least one of these tags',
	}),
	bookmarked: queryBoolean().meta({
		description: 'Only the templates you bookmarked',
	}),
});

export type ListTemplatesQueryDto = z.output<typeof listTemplatesQuerySchema>;

export const templateLogoQuerySchema = z.strictObject({
	[TEMPLATE_LOGO.VERSION_QUERY]: z.string().optional().meta({
		description: 'Version of the logo; it only makes the URL change with it',
	}),
	[TEMPLATE_LOGO.VARIANT_QUERY]: z
		.enum(TemplateLogoVariant)
		.default(TemplateLogoVariant.DEFAULT)
		.meta({
			description:
				'Which logo to return: the default one, or the variant for dark backgrounds',
		}),
});

export type TemplateLogoQueryDto = z.output<typeof templateLogoQuerySchema>;

export const templateSummarySchema = contract(
	'TemplateSummary',
	z.object({
		id: z.string().meta({ example: 'ghost' }),
		name: z.string().meta({ example: 'Ghost' }),
		version: z.string().meta({
			description: 'Version of the application the template deploys',
			example: '6.0.0',
		}),
		description: z.string(),
		tags: z.array(z.string()),
		links: z.record(z.string(), z.string()).meta({
			description:
				'Links of the application by kind, such as website, github and docs',
		}),
		logoUrl: z.string().meta({
			description:
				'Path of the logo under the API origin; it changes when the logo changes',
			example: '/api/templates/ghost/logo?v=1a2b3c4d5e6f7a8b',
		}),
		logoDarkUrl: z.string().nullable().meta({
			description:
				'Path of a logo variant made for dark backgrounds; null when the logo needs none',
			example: '/api/templates/ghost/logo?v=1a2b3c4d5e6f7a8b&variant=dark',
		}),
		bookmarked: z.boolean().meta({
			description: 'Whether you bookmarked the template',
		}),
	})
);

export type TemplateSummaryDto = z.input<typeof templateSummarySchema>;

export const templateTagSchema = contract(
	'TemplateTag',
	z.object({
		name: z.string().meta({ example: 'cms' }),
		templateCount: z.int(),
	})
);

export type TemplateTagDto = z.input<typeof templateTagSchema>;

const templateDomainSchema = contract(
	'TemplateDomain',
	z.object({
		serviceName: z.string().meta({
			description: 'Compose service the domain routes to',
		}),
		port: z.int(),
		path: z.string().nullable(),
	})
);

export const templateSchema = contract(
	'Template',
	templateSummarySchema.extend({
		compose: z.string().meta({
			description:
				'Compose file of the template, before its variables are filled in',
		}),
		toml: z.string().meta({
			description:
				'template.toml of the template: its variables, environment, file mounts and domains',
		}),
		instructions: z.string().nullable().meta({
			description: 'Instructions in Markdown; null when there are none',
		}),
		services: z.array(z.string()).meta({
			description: 'Compose services the template creates',
		}),
		domains: z.array(templateDomainSchema).meta({
			description:
				'Domains the template adds, each on a generated host with HTTPS',
		}),
	})
);

export type TemplateDto = z.input<typeof templateSchema>;

export const deployTemplateSchema = contract(
	'DeployTemplate',
	z.strictObject({
		environmentId: createServiceShape.environmentId,
		name: createServiceShape.name.optional().meta({
			description:
				'Name of the Compose project; defaults to the name of the template',
		}),
	})
);

export type DeployTemplateDto = z.output<typeof deployTemplateSchema>;

function presentLinks(links: Record<string, string>): Record<string, string> {
	return Object.fromEntries(Object.entries(links).filter(([, url]) => url));
}

export function toTemplateSummaryDto(
	{ blueprint: { meta }, logo, logoDark }: CatalogTemplate,
	bookmarked: boolean
): TemplateSummaryDto {
	return {
		id: meta.id,
		name: meta.name,
		version: meta.version,
		description: meta.description,
		tags: meta.tags,
		links: presentLinks(meta.links),
		logoUrl: logo.url,
		logoDarkUrl: logoDark?.url ?? null,
		bookmarked,
	};
}

export function toTemplateDto(
	template: CatalogTemplate,
	bookmarked: boolean
): TemplateDto {
	const { compose, toml, instructions, template: config } = template.blueprint;
	return {
		...toTemplateSummaryDto(template, bookmarked),
		compose,
		toml,
		instructions,
		services: template.services,
		domains: config.config.domains.map(({ serviceName, port, path }) => ({
			serviceName,
			port,
			path: path ?? null,
		})),
	};
}

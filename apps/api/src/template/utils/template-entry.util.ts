/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { extname, posix } from 'node:path';
import type { Blueprint } from '@snapflow/templates';
import { API_GLOBAL_PREFIX } from '../../common/constants/api-path.constants';
import { sha256Hex } from '../../common/utils/sha256.util';
import { draftServices } from '../../compose/utils/compose-draft.util';
import { TEMPLATE_LOGO, TEMPLATE_ROUTE } from '../constants/template.constants';
import { TemplateLogoVariant } from '../enums/template-logo-variant.enum';
import type {
	CatalogLogo,
	CatalogTemplate,
} from '../types/template-catalog.types';

const SEARCH_TEXT_SEPARATOR = ' ';

function logoUrl(
	templateId: string,
	data: Buffer,
	variant: TemplateLogoVariant
): string {
	const version = sha256Hex(data).slice(0, TEMPLATE_LOGO.VERSION_LENGTH);
	const path = posix.join(
		posix.sep,
		API_GLOBAL_PREFIX,
		TEMPLATE_ROUTE.ROOT,
		templateId,
		TEMPLATE_ROUTE.LOGO_SEGMENT
	);
	const query = new URLSearchParams({ [TEMPLATE_LOGO.VERSION_QUERY]: version });
	if (variant !== TemplateLogoVariant.DEFAULT) {
		query.set(TEMPLATE_LOGO.VARIANT_QUERY, variant);
	}
	return `${path}?${query}`;
}

export interface LogoFile {
	path: string;
	data: Buffer;
}

function catalogLogo(
	templateId: string,
	{ path, data }: LogoFile,
	variant: TemplateLogoVariant
): CatalogLogo {
	return {
		path,
		url: logoUrl(templateId, data, variant),
		contentType:
			TEMPLATE_LOGO.CONTENT_TYPES[extname(path).toLowerCase()] ??
			TEMPLATE_LOGO.FALLBACK_CONTENT_TYPE,
	};
}

export function catalogTemplate(
	blueprint: Blueprint,
	logo: LogoFile,
	logoDark: LogoFile | null
): CatalogTemplate {
	const { id, name, description, tags } = blueprint.meta;
	return {
		blueprint,
		services: draftServices(blueprint.compose).map((service) => service.name),
		logo: catalogLogo(id, logo, TemplateLogoVariant.DEFAULT),
		logoDark: logoDark
			? catalogLogo(id, logoDark, TemplateLogoVariant.DARK)
			: null,
		searchText: [name, description, ...tags]
			.join(SEARCH_TEXT_SEPARATOR)
			.toLowerCase(),
	};
}

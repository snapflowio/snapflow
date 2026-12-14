/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ORIGIN_HOSTNAME_PREFIX } from '../../networking/constants/networking.constants';
import { DEPLOYMENT_ADDRESS } from '../../networking/constants/public-port.constants';
import {
	TEMPLATE_RESOURCE_NAME_PREFIX,
	TEMPLATE_SLUG,
} from '../constants/template-deployment.constants';
import { randomTemplateString } from './template-generated-secret.util';

const NON_LABEL_CHARACTERS = /[^a-z0-9]+/g;
const COMBINING_MARKS = /\p{M}/gu;
const EDGE_SEPARATORS = /^-+|-+$/g;
const STARTS_WITH_LETTER = /^[a-z]/;

const MAXIMUM_BASE_LENGTH =
	DEPLOYMENT_ADDRESS.maximumLabelLength -
	TEMPLATE_SLUG.separator.length -
	TEMPLATE_SLUG.suffixLength;

function labelText(value: string): string {
	return value
		.normalize('NFKD')
		.replace(COMBINING_MARKS, '')
		.toLowerCase()
		.replace(NON_LABEL_CHARACTERS, TEMPLATE_SLUG.separator)
		.replace(EDGE_SEPARATORS, '');
}

export function templateSlugBase(name: string, templateId: string): string {
	const named = labelText(name);
	const base =
		STARTS_WITH_LETTER.test(named) &&
		!`${named}${TEMPLATE_SLUG.separator}`.startsWith(ORIGIN_HOSTNAME_PREFIX)
			? named
			: labelText(`${templateId}${TEMPLATE_SLUG.separator}${named}`);
	const bounded = base
		.slice(0, MAXIMUM_BASE_LENGTH)
		.replace(EDGE_SEPARATORS, '');
	return bounded.length > 0 ? bounded : TEMPLATE_SLUG.fallbackBase;
}

export function templateSlugCandidate(base: string): string {
	const suffix = randomTemplateString(
		TEMPLATE_SLUG.suffixAlphabet,
		TEMPLATE_SLUG.suffixLength
	);
	return `${base}${TEMPLATE_SLUG.separator}${suffix}`;
}

export function templateResourceName(slug: string, name: string): string {
	return [TEMPLATE_RESOURCE_NAME_PREFIX, slug, name].join(
		TEMPLATE_SLUG.separator
	);
}

export function templateSandboxName(slug: string): string {
	return [TEMPLATE_RESOURCE_NAME_PREFIX, slug].join(TEMPLATE_SLUG.separator);
}

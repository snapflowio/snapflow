/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { TemplateInputValues } from '@snapflow/schemas/template/schemas/template-requests.schema';
import { Path } from '@/constants/paths';

export const TEMPLATE_GALLERY_PATH = '/templates';
export const TEMPLATE_DASHBOARD_PATH = `${Path.DASHBOARD}/templates`;
export const TEMPLATE_INPUT_QUERY_PREFIX = 'input.';

export function templatePagePath(templateId: string): string {
	return `${TEMPLATE_GALLERY_PATH}/${encodeURIComponent(templateId)}`;
}

export function templateDeployHref(
	templateId: string,
	prefill: TemplateInputValues = {}
): string {
	const query = new URLSearchParams(
		Object.entries(prefill).map(([name, value]) => [
			`${TEMPLATE_INPUT_QUERY_PREFIX}${name}`,
			String(value),
		])
	);
	const search = query.size > 0 ? `?${query}` : '';
	return `${TEMPLATE_DASHBOARD_PATH}/${encodeURIComponent(templateId)}${search}`;
}

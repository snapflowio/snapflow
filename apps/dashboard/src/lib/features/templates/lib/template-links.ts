/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { TemplateSummary } from '@snapflow/api-client';

export interface TemplateLink {
	kind: string;
	label: string;
	href: string;
}

const LINK_LABEL: Readonly<Record<string, string>> = {
	website: 'Website',
	docs: 'Docs',
	github: 'GitHub',
};

const WEB_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:']);

function linkLabel(kind: string): string {
	return LINK_LABEL[kind] ?? `${kind.charAt(0).toUpperCase()}${kind.slice(1)}`;
}

function isWebAddress(value: string): boolean {
	return URL.canParse(value) && WEB_PROTOCOLS.has(new URL(value).protocol);
}

export function templateLinks(
	template: Pick<TemplateSummary, 'links'>
): TemplateLink[] {
	return Object.entries(template.links)
		.filter(([, href]) => isWebAddress(href))
		.map(([kind, href]) => ({ kind, label: linkLabel(kind), href }));
}

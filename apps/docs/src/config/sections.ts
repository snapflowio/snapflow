/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DOCS_BASE } from './site';

export const SECTION_GROUP = {
	HOSTS: 'Hosts',
	SDK: 'SDK',
	CHANGELOG: 'Changelog',
} as const;

export interface DocsSection {
	readonly id: string;
	readonly label: string;
	readonly href: string;
	readonly sidebarGroup?: string;
}

const DOCS_SECTION: DocsSection = {
	id: 'docs',
	label: 'Docs',
	href: `${DOCS_BASE}/`,
};

function groupSection(id: string, sidebarGroup: string): DocsSection {
	return {
		id,
		label: sidebarGroup,
		href: `${DOCS_BASE}/${id}/`,
		sidebarGroup,
	};
}

export const DOCS_SECTIONS: readonly DocsSection[] = [
	DOCS_SECTION,
	groupSection('hosts', SECTION_GROUP.HOSTS),
	groupSection('sdk', SECTION_GROUP.SDK),
	groupSection('changelog', SECTION_GROUP.CHANGELOG),
];

export const SECTION_SIDEBAR_GROUPS: ReadonlySet<string> = new Set(
	DOCS_SECTIONS.flatMap(({ sidebarGroup }) =>
		sidebarGroup ? [sidebarGroup] : []
	)
);

export function sectionForPath(pathname: string): DocsSection {
	return (
		DOCS_SECTIONS.find(
			({ href, sidebarGroup }) =>
				sidebarGroup !== undefined &&
				(pathname === href.slice(0, -1) || pathname.startsWith(href))
		) ?? DOCS_SECTION
	);
}

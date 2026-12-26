/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	defineRouteMiddleware,
	type StarlightRouteData,
} from '@astrojs/starlight/route-data';
import { SDK_REFERENCE } from './config/sdk-reference';
import { SECTION_SIDEBAR_GROUPS, sectionForPath } from './config/sections';

type SidebarEntry = StarlightRouteData['sidebar'][number];
type SidebarLink = Extract<SidebarEntry, { type: 'link' }>;
type Pagination = StarlightRouteData['pagination'];

function sectionSidebar(
	sidebar: readonly SidebarEntry[],
	sidebarGroup: string | undefined
): SidebarEntry[] {
	if (sidebarGroup === undefined) {
		return sidebar.filter(
			(entry) =>
				entry.type !== 'group' || !SECTION_SIDEBAR_GROUPS.has(entry.label)
		);
	}
	return sidebar.flatMap((entry) =>
		entry.type === 'group' && entry.label === sidebarGroup ? entry.entries : []
	);
}

function links(sidebar: readonly SidebarEntry[]): SidebarLink[] {
	return sidebar.flatMap((entry) =>
		entry.type === 'group' ? links(entry.entries) : [entry]
	);
}

type PaginationSetting = StarlightRouteData['entry']['data']['prev'];

function neighbour(
	setting: PaginationSetting,
	sectionLinks: readonly SidebarLink[],
	index: number,
	authored: SidebarLink | undefined
): SidebarLink | undefined {
	if (setting === false) {
		return undefined;
	}
	if (setting === undefined || setting === true) {
		return index >= 0 ? sectionLinks[index] : undefined;
	}
	return authored;
}

function sectionPagination(
	sidebar: readonly SidebarEntry[],
	current: Pagination,
	data: StarlightRouteData['entry']['data']
): Pagination {
	const sectionLinks = links(sidebar);
	const index = sectionLinks.findIndex(({ isCurrent }) => isCurrent);
	if (index === -1) {
		return current;
	}
	return {
		prev: neighbour(data.prev, sectionLinks, index - 1, current.prev),
		next: neighbour(data.next, sectionLinks, index + 1, current.next),
	};
}

type HeadEntry = StarlightRouteData['head'][number];

const NOT_FOUND_ID = '404';
const OPEN_GRAPH_LOCALE = 'en_US';
const DESCRIPTION_KEYS = new Set(['description', 'og:description']);

function metaKey(entry: HeadEntry) {
	const { name, property } = entry.attrs ?? {};
	return String(property ?? name ?? '');
}

function isGeneratedSdkPage(id: string): boolean {
	return (
		id === SDK_REFERENCE.output || id.startsWith(`${SDK_REFERENCE.output}/`)
	);
}

function pageDescription(route: StarlightRouteData) {
	const { title, description } = route.entry.data;
	if (description) return description;
	return isGeneratedSdkPage(route.id)
		? `${title} in the Snapflow TypeScript SDK reference.`
		: undefined;
}

function refineHead(route: StarlightRouteData) {
	const description = pageDescription(route);
	route.head = route.head.map((entry) => {
		if (entry.tag !== 'meta') return entry;
		const key = metaKey(entry);
		if (key === 'og:locale') {
			return {
				...entry,
				attrs: { ...entry.attrs, content: OPEN_GRAPH_LOCALE },
			};
		}
		if (description && DESCRIPTION_KEYS.has(key)) {
			return { ...entry, attrs: { ...entry.attrs, content: description } };
		}
		return entry;
	});
	if (route.id === NOT_FOUND_ID) {
		route.head.push({
			tag: 'meta',
			attrs: { name: 'robots', content: 'noindex' },
		});
	}
}

export const onRequest = defineRouteMiddleware(async (context, next) => {
	await next();
	const route = context.locals.starlightRoute;
	refineHead(route);
	const section = sectionForPath(context.url.pathname);
	route.sidebar = sectionSidebar(route.sidebar, section.sidebarGroup);
	route.pagination = sectionPagination(
		route.sidebar,
		route.pagination,
		route.entry.data
	);
});

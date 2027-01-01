<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { ResourceHeaderProps } from '#lib/components/resource/resource-header.svelte';

export type NewServiceToolbar = Pick<
	ResourceHeaderProps,
	'search' | 'views' | 'filter' | 'filterTags' | 'onClearFilters'
>;

interface NewServicePageProps {
	projectId: string;
	environmentId: string;
	title?: string;
	description: string;
	toolbar?: NewServiceToolbar;
	children: Snippet;
}

const NEW_SERVICE_LABEL = 'New service';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { environmentQueryOptions } from '#lib/api/environments.ts';
import { projectQueryOptions } from '#lib/api/projects.ts';
import { keyboardScroll } from '#lib/components/page/keyboard-scroll.ts';
import {
	PAGE_BODY_SCROLL_CLASS,
	PAGE_FILL_COLUMN_CLASS,
} from '#lib/components/page/page-layout.ts';
import Resource from '#lib/components/resource/resource.svelte';
import type { ResourceCrumb } from '#lib/components/resource/resource-breadcrumbs.svelte';
import ResourceHeader from '#lib/components/resource/resource-header.svelte';
import {
	environmentHref,
	newServiceHref,
	projectHref,
} from '#lib/features/environments/lib/environment-routes.ts';
import { useEnvironmentPane } from '#lib/features/environments/state/project-pane.svelte.ts';
import Folder from '~icons/keyline-icons/folder-two-tone';

let {
	projectId,
	environmentId,
	title,
	description,
	toolbar,
	children,
}: NewServicePageProps = $props();

useEnvironmentPane(() => ({ projectId, environmentId }));

const projectQuery = createQuery(() => projectQueryOptions(projectId));
const environmentQuery = createQuery(() =>
	environmentQueryOptions(environmentId)
);
const breadcrumbs = $derived<readonly ResourceCrumb[]>([
	{
		label: projectQuery.data?.name ?? 'Project',
		href: projectHref(projectId),
		icon: Folder,
	},
	{
		label: environmentQuery.data?.name ?? 'Environment',
		href: environmentHref(projectId, environmentId),
	},
	{
		label: NEW_SERVICE_LABEL,
		href: newServiceHref(projectId, environmentId),
	},
	...(title ? [{ label: title }] : []),
]);
</script>

<svelte:head>
	<title>{title ?? NEW_SERVICE_LABEL} · Snapflow</title>
</svelte:head>

<Resource>
	<ResourceHeader {breadcrumbs} info={description} {...toolbar} />
	<div class={PAGE_BODY_SCROLL_CLASS} {@attach keyboardScroll}>
		<div class={PAGE_FILL_COLUMN_CLASS}>
			{@render children()}
		</div>
	</div>
</Resource>

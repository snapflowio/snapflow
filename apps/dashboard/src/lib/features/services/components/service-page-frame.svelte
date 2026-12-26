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
import type { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';

export interface ServicePageSubview {
	label: string;
	description: string;
	backHref: string;
}

interface ServicePageFrameProps {
	page: ServicePage;
	subview?: ServicePageSubview | null;
	actions?: Snippet;
	children: Snippet;
}
</script>

<script lang="ts">
import ResourcePageFrame from '#lib/components/resource/resource-page-frame.svelte';
import {
	servicePageDescription,
	servicePageLabel,
} from '#lib/features/services/lib/navigation/service-navigation.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

let { page, subview, actions, children }: ServicePageFrameProps = $props();

const detail = getServiceDetail();
const pageLabel = $derived(servicePageLabel(page));
</script>

<ResourcePageFrame
	label={subview?.label ?? pageLabel}
	description={subview?.description ??
		servicePageDescription(detail.service.kind, page)}
	name={detail.service.name}
	back={subview ? { label: pageLabel, href: subview.backHref } : undefined}
	{actions}
	{children}
/>

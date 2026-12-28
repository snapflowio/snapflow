<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServiceListItem } from '@snapflow/api-client';

interface ServiceCardProps {
	service: ServiceListItem;
	placement: string;
	href: string;
	selected: boolean;
	selectable: boolean;
	selecting: boolean;
	onSelectedChange: (selected: boolean) => void;
}

const SINGLE_REPLICA = 1;
const SUBTITLE_SEPARATOR = ' · ';
</script>

<script lang="ts">
import ResourceCard from '#lib/components/resource/resource-card.svelte';
import { serviceReplicasLabel } from '#lib/features/services/lib/service-details.ts';
import {
	serviceTile,
	serviceTypeLabel,
} from '#lib/features/services/lib/service-kind.ts';
import TagBadges from '#lib/features/tags/components/tag-badges.svelte';
import ServiceStateBadge from './service-state-badge.svelte';

let {
	service,
	placement,
	href,
	selected,
	selectable,
	selecting,
	onSelectedChange,
}: ServiceCardProps = $props();
</script>

{#snippet tags()}
	<TagBadges tags={service.tags} />
{/snippet}

{#snippet footer()}
	<span class="truncate">
		{[
			placement,
			service.replicas > SINGLE_REPLICA && serviceReplicasLabel(service),
		]
			.filter(Boolean)
			.join(SUBTITLE_SEPARATOR)}
	</span>
	<ServiceStateBadge {service} />
{/snippet}

<ResourceCard
	id={service.id}
	{href}
	title={service.name}
	description={service.description || serviceTypeLabel(service)}
	{...serviceTile(service)}
	meta={service.tags.length > 0 ? tags : undefined}
	{footer}
	selection={selectable
		? {
				selected,
				selecting,
				onChange: onSelectedChange,
				label: `Select ${service.name}`,
			}
		: undefined}
/>

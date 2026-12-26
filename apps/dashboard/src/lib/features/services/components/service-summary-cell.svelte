<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServiceSummary } from '@snapflow/api-client';

const SCOPE_SEPARATOR = ' / ';
</script>

<script lang="ts">
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import NameCell from '#lib/components/resource/table/name-cell.svelte';
import {
	serviceTile,
	serviceTypeLabel,
} from '#lib/features/services/lib/service-kind.ts';

let { service }: { service: ServiceSummary | null } = $props();
</script>

{#if service}
	<NameCell
		name={service.name}
		tile={{ ...serviceTile(service), label: serviceTypeLabel(service) }}
		secondary={[service.projectName, service.environmentName].join(
			SCOPE_SEPARATOR
		)}
	/>
{:else}
	<EmptyCell />
{/if}

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServiceDomain } from '@snapflow/api-client';

interface ServiceDomainLinksProps {
	domains: readonly ServiceDomain[];
}
</script>

<script lang="ts">
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import { domainUrl } from '#lib/features/domains/lib/domain-form.ts';

let { domains }: ServiceDomainLinksProps = $props();

const first = $derived(domains[0]);
const others = $derived(domains.slice(1));
</script>

{#if first}
	<span class="flex min-w-0 items-center gap-1.5">
		<a
			href={domainUrl(first)}
			target="_blank"
			rel="noopener noreferrer"
			title={domainUrl(first)}
			class="truncate rounded-sm text-(--text-primary) underline-offset-4 outline-none hover-hover:underline focus-visible:focus-ring"
			onclick={(event) => event.stopPropagation()}
		>
			{first.host}
		</a>
		{#if others.length > 0}
			<Badge
				size="sm"
				variant="outline"
				tooltip={others.map(({ host }) => host).join(', ')}
			>
				+{others.length}
			</Badge>
		{/if}
	</span>
{:else}
	<EmptyCell />
{/if}

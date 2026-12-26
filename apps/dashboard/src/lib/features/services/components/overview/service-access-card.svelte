<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

const ACCESS_DESCRIPTION =
	'The public domains of this service, and the name other services use to reach it.';
</script>

<script lang="ts">
import ExternalLink from '@lucide/svelte/icons/external-link';
import Globe from '@lucide/svelte/icons/globe';
import SectionCard from '#lib/components/detail/section-card.svelte';
import IconTile from '#lib/components/ui/avatar/icon-tile.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import DomainStateBadge from '#lib/features/domains/components/domain-state-badge.svelte';
import { domainUrl } from '#lib/features/domains/lib/domain-form.ts';
import ServiceIdentity from '#lib/features/services/components/overview/service-identity.svelte';
import {
	ServicePage,
	servicePageHref,
} from '#lib/features/services/lib/navigation/service-routes.ts';

let { detail }: { detail: ServiceDetail } = $props();

const domains = $derived(detail.domains);
</script>

{#snippet actions()}
	<Chip
		size="compact"
		variant="secondary"
		href={servicePageHref(
			detail.service,
			detail.projectId,
			ServicePage.Domains
		)}
	>
		Manage domains
	</Chip>
{/snippet}

<SectionCard
	title="Access"
	description={ACCESS_DESCRIPTION}
	actions={detail.hasDomains ? actions : undefined}
	loading={detail.hasDomains && detail.domainsQuery.isPending}
>
	{#if detail.hasDomains}
		{#if domains.length === 0}
			<p
				class="rounded-xl border border-border border-dashed px-4 py-3 text-(--text-muted) text-sm"
			>
				No public domain. Add one to reach this service from the internet.
			</p>
		{:else}
			<ul
				class="divide-y divide-border overflow-hidden rounded-xl border border-border"
			>
				{#each domains as domain (domain.id)}
					<li class="flex min-w-0 items-center gap-3 px-4 py-3">
						<IconTile icon={Globe} size="sm" />
						<a
							href={domainUrl(domain)}
							target="_blank"
							rel="noopener noreferrer"
							class="inline-flex min-w-0 items-center gap-2 rounded-sm text-(--text-primary) text-sm outline-none hover-hover:underline focus-visible:focus-ring"
						>
							<span class="truncate">{domainUrl(domain)}</span>
							<ExternalLink class="size-3.5 shrink-0 text-(--text-icon)" />
						</a>
						<span class="ml-auto flex shrink-0">
							<DomainStateBadge {domain} />
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
	<ServiceIdentity service={detail.service} />
</SectionCard>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const DETAIL_COLUMNS = 4;

import type { OwnedDomains } from '#lib/features/domains/state/owned-domains.svelte.ts';

const PROPAGATION_NOTE =
	'Wait for DNS propagation (usually 15-30 minutes). Snapflow checks the records on its own and issues the certificate.';
</script>

<script lang="ts">
import { DomainVerificationState } from '@snapflow/api-client';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup from '#lib/components/stat/stat-group.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import DomainDnsRecord from '#lib/features/domains/components/domain-dns-record.svelte';
import DomainStateBadge from '#lib/features/domains/components/domain-state-badge.svelte';
import { domainUrl, needsDns } from '#lib/features/domains/lib/domain-form.ts';
import Globe from '~icons/keyline-icons/globe-two-tone';

let { state: list }: { state: OwnedDomains } = $props();

const domain = $derived(list.panel.lastRow);
</script>

{#snippet actions()}
	{#if domain}
		{const current = $derived(domain)}
		{#if list.canWrite && needsDns(current)}
			<Chip
				variant="secondary"
				size="compact"
				loading={list.validating(current)}
				onclick={() => list.validate.mutate(current)}
			>
				Validate DNS
			</Chip>
		{/if}
		<Chip
			variant="secondary"
			size="compact"
			leftIcon={Globe}
			href={domainUrl(current)}
			target="_blank"
			rel="noopener noreferrer"
		>
			Open
		</Chip>
	{/if}
{/snippet}

<ResourceDetailsPanel
	open={list.panel.row !== null}
	title={domain?.host ?? 'Domain'}
	width="wide"
	onClose={list.panel.close}
	onPrevious={list.panel.previous}
	onNext={list.panel.next}
	{actions}
>
	{#if domain}
		<div class="flex flex-col gap-6">
			<StatGroup
				variant="plain"
				columns={DETAIL_COLUMNS}
				label="Domain details"
			>
				<Stat size="sm" label="Certificate">
					<DomainStateBadge {domain} />
				</Stat>
				<Stat
					size="sm"
					label="Type"
					value={needsDns(domain) ? 'Your domain' : 'Snapflow domain'}
				/>
				<Stat size="sm" label="Port" value={String(domain.port)} />
				<Stat size="sm" label="Path" value={domain.path} />
				<Stat
					size="sm"
					label="Search engines"
					value={domain.noIndex ? 'Hidden' : 'Allowed'}
				/>
			</StatGroup>
			{#if domain.lastError}
				<Notice
					tone={domain.verificationState === DomainVerificationState.Failed
						? 'error'
						: 'warning'}
					title="Not verified yet"
					description={domain.lastError}
				/>
			{/if}
			{#if domain.verificationRecords.length > 0}
				<section class="flex flex-col gap-3">
					<div class="flex flex-col gap-1">
						<h3 class="card-title">DNS configuration</h3>
						<p class="text-pretty text-(--text-muted) text-sm">
							To use your custom domain, add these records at your DNS provider.
						</p>
					</div>
					{#each domain.verificationRecords as record (`${record.type}:${record.name}:${record.value}`)}
						<DomainDnsRecord {record} />
					{/each}
					<p class="text-pretty text-(--text-muted) text-sm">
						{PROPAGATION_NOTE}
					</p>
				</section>
			{:else if !needsDns(domain)}
				<p class="text-pretty text-(--text-muted) text-sm">
					This host is on the Snapflow domain. It needs no DNS records and its
					certificate is managed for you.
				</p>
			{/if}
		</div>
	{/if}
</ResourceDetailsPanel>

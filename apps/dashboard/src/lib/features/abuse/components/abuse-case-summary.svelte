<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { type AbuseAppeal, WorkloadOwnerKind } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { environmentQueryOptions } from '#lib/api/environments.ts';
import { serviceQueryOptions } from '#lib/api/services/services.ts';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import {
	ABUSE_ACTION_LABEL,
	categoriesLabel,
	findingsLabel,
} from '#lib/features/abuse/lib/abuse-appeal.ts';
import { sandboxHref } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { serviceHref } from '#lib/features/services/lib/navigation/service-routes.ts';
import { sentenceCase } from '#lib/utils/text.ts';

interface AbuseCaseSummaryProps {
	appeal: AbuseAppeal;
}

let { appeal }: AbuseCaseSummaryProps = $props();

const { resource } = $derived(appeal);
const serviceQuery = createQuery(() => ({
	...serviceQueryOptions(resource.id),
	enabled:
		resource.kind === WorkloadOwnerKind.Service ||
		resource.kind === WorkloadOwnerKind.Build,
}));
const environmentQuery = createQuery(() => ({
	...environmentQueryOptions(serviceQuery.data?.environmentId ?? ''),
	enabled: serviceQuery.data !== undefined,
}));
const href = $derived.by(() => {
	if (resource.kind === WorkloadOwnerKind.Sandbox) {
		return sandboxHref(resource.id);
	}
	return serviceQuery.data && environmentQuery.data
		? serviceHref(serviceQuery.data, environmentQuery.data.projectId)
		: undefined;
});
</script>

<KeyValueList>
	<KeyValueRow
		label={sentenceCase(resource.kind)}
		value={resource.name}
		{href}
	/>
	<KeyValueRow label="Reported for" value={categoriesLabel(appeal)} />
	{#if appeal.findings.length > 0}
		<KeyValueRow label="Detected" value={findingsLabel(appeal)} />
	{/if}
	<KeyValueRow label="First seen">
		<Timestamp value={appeal.firstSeenAt} />
	</KeyValueRow>
	{#if appeal.throttledAt}
		{const throttledAt = $derived(appeal.throttledAt)}
		<KeyValueRow label="Network traffic limited">
			<Timestamp value={throttledAt} />
		</KeyValueRow>
	{/if}
	{#each appeal.actions as action (`${action.action}-${action.createdAt}`)}
		<KeyValueRow label={ABUSE_ACTION_LABEL[action.action]}>
			<Timestamp value={action.createdAt} />
		</KeyValueRow>
	{/each}
	{#if appeal.resolvedAt}
		{const resolvedAt = $derived(appeal.resolvedAt)}
		<KeyValueRow label="Resolved">
			<Timestamp value={resolvedAt} />
		</KeyValueRow>
	{/if}
</KeyValueList>

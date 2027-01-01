<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { EnvironmentSummary } from '@snapflow/api-client';
import type { MemberProjectAccess } from '#lib/features/organizations/state/member-project-access.svelte.ts';

interface MemberProjectAccessEnvironmentProps {
	access: MemberProjectAccess;
	environment: EnvironmentSummary;
	disabled: boolean;
}

const NO_ACCESS_LABEL = 'No access';
const ALL_SERVICES_LABEL = 'All services';
</script>

<script lang="ts">
import IconTile from '#lib/components/ui/avatar/icon-tile.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Checkbox from '#lib/components/ui/checkbox/checkbox.svelte';
import {
	environmentGrantState,
	GrantState,
	grantedServiceCount,
} from '#lib/features/organizations/lib/member-project-access.ts';
import {
	serviceKindLabel,
	serviceTile,
} from '#lib/features/services/lib/service-kind.ts';
import { pluralize } from '#lib/utils/text.ts';
import Layers from '~icons/keyline-icons/layers-two-tone';

let { access, environment, disabled }: MemberProjectAccessEnvironmentProps =
	$props();

const services = $derived(access.servicesOf(environment.id));
const serviceIds = $derived(services.map(({ id }) => id));
const grant = $derived(access.grantOf(environment.projectId));
const state = $derived(
	environmentGrantState(grant, environment.id, serviceIds)
);
const allServices = $derived(
	state === GrantState.Full && grant?.serviceIds === null
);
const caption = $derived.by(() => {
	if (state === GrantState.None) return NO_ACCESS_LABEL;
	if (allServices) return ALL_SERVICES_LABEL;
	return `${grantedServiceCount(grant, environment.id, serviceIds)} of ${pluralize(services.length, 'service')}`;
});
const environmentId = $props.id();
</script>

<div class="border-border border-t">
	<div class="flex min-h-10 items-center gap-2 py-1.5 pr-3 pl-11">
		<Checkbox
			id={environmentId}
			checked={access.checkboxState(state)}
			{disabled}
			onCheckedChange={(on) =>
				access.setEnvironment(environment.projectId, environment.id, on)}
		/>
		<IconTile icon={Layers} size="sm" />
		<label for={environmentId} class="flex min-w-0 flex-1 items-center gap-2">
			<span class="truncate text-(--text-primary) text-sm">
				{environment.name}
			</span>
			<span class="truncate text-(--text-muted) text-xs">{caption}</span>
		</label>
		{#if allServices}
			<Badge size="sm">All</Badge>
		{/if}
	</div>
	{#each services as service (service.id)}
		{const serviceId = $derived(`${environmentId}-${service.id}`)}
		<div
			class="flex min-h-10 items-center gap-2 border-border border-t py-1.5 pr-3 pl-[4.25rem]"
		>
			<Checkbox
				id={serviceId}
				checked={access.serviceChecked(
					environment.projectId,
					environment.id,
					service.id
				)}
				{disabled}
				onCheckedChange={(on) =>
					access.setService(
						environment.projectId,
						environment.id,
						service.id,
						on
					)}
			/>
			<IconTile {...serviceTile(service)} size="sm" />
			<label for={serviceId} class="flex min-w-0 flex-1 items-center gap-2">
				<span class="truncate text-(--text-primary) text-sm">
					{service.name}
				</span>
				<span class="shrink-0 text-(--text-muted) text-xs">
					{serviceKindLabel(service.kind)}
				</span>
			</label>
		</div>
	{:else}
		<p
			class="border-border border-t py-2 pr-3 pl-[4.25rem] text-(--text-muted) text-xs"
		>
			No services found
		</p>
	{/each}
</div>

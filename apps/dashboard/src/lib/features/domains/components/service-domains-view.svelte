<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { DomainOwnerKind } from '@snapflow/api-client';
import type { DomainOwner } from '#lib/api/domains.ts';
import HeaderActionCluster from '#lib/components/page/header-action-cluster.svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import MaintenanceSection from '#lib/features/domains/components/maintenance-section.svelte';
import OwnedDomainsList from '#lib/features/domains/components/owned-domains-list.svelte';
import { OwnedDomains } from '#lib/features/domains/state/owned-domains.svelte.ts';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import Dice5 from '~icons/keyline-icons/dice-5-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';

const detail = getServiceDetail();
const owner: DomainOwner = $derived({
	kind: DomainOwnerKind.Service,
	id: detail.serviceId,
});
const list = new OwnedDomains(
	() => owner,
	() => (detail.isCompose ? detail.serviceId : null)
);
const actions: readonly HeaderAction[] = $derived([
	{
		id: 'generate',
		label: 'Generate domain',
		icon: Dice5,
		visible: list.canWrite,
		pending: list.generate.isPending,
		onSelect: list.addGenerated,
	},
	{
		id: 'add',
		kind: 'primary',
		label: 'Add domain',
		icon: Plus,
		visible: list.canWrite,
		onSelect: list.add,
	},
]);
</script>

{#snippet pageActions()}
	<HeaderActionCluster size="compact" {actions} />
{/snippet}

<ServicePageFrame page={ServicePage.Domains} actions={pageActions}>
	<OwnedDomainsList
		{list}
		noun="service"
		composeId={detail.isCompose ? detail.serviceId : null}
	>
		<MaintenanceSection {detail} canWrite={list.canWrite} />
	</OwnedDomainsList>
</ServicePageFrame>

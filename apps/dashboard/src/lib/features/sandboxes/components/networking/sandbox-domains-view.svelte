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
import Chip from '#lib/components/ui/chip/chip.svelte';
import OwnedDomainsList from '#lib/features/domains/components/owned-domains-list.svelte';
import { OwnedDomains } from '#lib/features/domains/state/owned-domains.svelte.ts';
import SandboxPageFrame from '#lib/features/sandboxes/components/sandbox-page-frame.svelte';
import { SandboxPage } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import Plus from '~icons/keyline-icons/plus-two-tone';

const detail = getSandboxDetail();
const owner: DomainOwner = $derived({
	kind: DomainOwnerKind.Sandbox,
	id: detail.sandbox.id,
});
const list = new OwnedDomains(() => owner);
</script>

{#snippet pageActions()}
	{#if list.canWrite && detail.canWrite}
		<Chip size="compact" variant="primary" leftIcon={Plus} onclick={list.add}>
			Add domain
		</Chip>
	{/if}
{/snippet}

<SandboxPageFrame page={SandboxPage.Domains} actions={pageActions}>
	<OwnedDomainsList {list} noun="sandbox" />
</SandboxPageFrame>

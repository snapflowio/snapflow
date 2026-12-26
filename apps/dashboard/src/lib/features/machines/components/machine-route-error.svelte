<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { HttpStatus } from '#lib/api/errors/error-catalog.ts';
import SectionError from '#lib/components/app/section-error.svelte';
import { Path } from '#lib/routing/paths.ts';
import { refreshAll } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';

const notFound = $derived(page.status === HttpStatus.NOT_FOUND);
</script>

<svelte:head>
	<title>
		{notFound ? 'Machine not found' : 'Machines unavailable'}
		· Snapflow
	</title>
</svelte:head>

{#if notFound}
	<SectionError
		level={1}
		title="Machine not found"
		backHref={resolve(Path.MACHINES)}
		backLabel="Back to machines"
	/>
{:else}
	<SectionError
		level={1}
		title="Couldn't load machines"
		details={page.error?.details}
		backHref={resolve(Path.MACHINES)}
		backLabel="Back to machines"
		onRetry={refreshAll}
	/>
{/if}

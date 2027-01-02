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
import ErrorShell from '#lib/components/app/error-shell.svelte';
import SectionError from '#lib/components/app/section-error.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { Path } from '#lib/routing/paths.ts';
import { refreshAll } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import ArrowLeft from '~icons/keyline-icons/arrow-left-two-tone';
import Compass from '~icons/keyline-icons/compass-two-tone';

interface RouteErrorProps {
	title?: string;
	backHref?: string;
	backLabel?: string;
}

let {
	title,
	backHref = resolve(Path.HOME),
	backLabel = 'Go to dashboard',
}: RouteErrorProps = $props();

const NOT_FOUND_TITLE = 'Page not found';
const NOT_FOUND_DESCRIPTION =
	'It may have moved, the link is wrong, or it belongs to another organization. Switch the organization in the sidebar if you have more than one.';
const ERROR_TITLE = 'Something went wrong';

const notFound = $derived(page.status === HttpStatus.NOT_FOUND);
</script>

<svelte:head>
	<title>
		{notFound ? NOT_FOUND_TITLE : (title ?? ERROR_TITLE)}
		· Snapflow
	</title>
</svelte:head>

{#snippet compassIcon()}
	<Compass class="size-5.5" />
{/snippet}

<div class="flex h-full min-h-0 flex-1 flex-col overflow-y-auto">
	{#if notFound}
		<ErrorShell
			title={NOT_FOUND_TITLE}
			description={NOT_FOUND_DESCRIPTION}
			icon={compassIcon}
		>
			<Chip leftIcon={ArrowLeft} onclick={() => history.back()}>Go back</Chip>
			<Chip href={resolve(Path.HOME)} variant="primary">Go to dashboard</Chip>
		</ErrorShell>
	{:else}
		<SectionError
			level={1}
			title={title ?? page.error?.message ?? ERROR_TITLE}
			details={page.error?.details}
			{backHref}
			{backLabel}
			onRetry={refreshAll}
		/>
	{/if}
</div>

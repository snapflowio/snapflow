<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const SIGN_OUT_DELAY_MS = 1500;
const TITLE = 'Your session expired';
const SIGNING_OUT_MESSAGE = 'Signing you out…';
</script>

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { onMount } from 'svelte';
import { signOutMutationOptions } from '#lib/api/auth/session.ts';
import { inlineFailureMutation } from '#lib/api/client/mutation-meta.ts';
import { userErrorMessage } from '#lib/api/errors/api-error-details.ts';
import ErrorShell from '#lib/components/app/error-shell.svelte';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Spinner from '#lib/components/ui/spinner.svelte';
import LogOut from '~icons/keyline-icons/log-out-two-tone';

const signingOut = createMutation(() =>
	inlineFailureMutation(signOutMutationOptions())
);
const failure = $derived(
	signingOut.isError ? userErrorMessage(signingOut.error) : null
);

function leave(): void {
	signingOut.mutate(undefined, {
		onError: (error) => announcer.announce(userErrorMessage(error)),
	});
}

function takeFocus(dialog: HTMLElement): void {
	dialog.focus();
}

onMount(() => {
	const timer = setTimeout(leave, SIGN_OUT_DELAY_MS);
	return () => clearTimeout(timer);
});
</script>

{#snippet icon()}
	{#if failure}
		<LogOut class="size-5.5" />
	{:else}
		<Spinner class="size-5.5" />
	{/if}
{/snippet}

<div
	role="alertdialog"
	aria-modal="true"
	aria-label={TITLE}
	tabindex="-1"
	{@attach takeFocus}
	class="fixed inset-0 z-(--z-takeover) flex bg-bg outline-none"
>
	<ErrorShell title={TITLE} description={failure ?? SIGNING_OUT_MESSAGE} {icon}>
		{#if failure}
			<Chip variant="primary" onclick={leave}>Try again</Chip>
		{/if}
	</ErrorShell>
</div>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipCopyInput from '#lib/components/ui/chip/chip-copy-input.svelte';
import ChipSwitch from '#lib/components/ui/chip/chip-switch.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import {
	INSTALL_PLATFORM_OPTIONS,
	InstallPlatform,
	installCommandFor,
	windowsOffered as offersWindows,
} from '#lib/features/machines/lib/enroll/install-platform.ts';
import type { MachineEnrollment } from '#lib/features/machines/state/machine-enrollment.svelte.ts';
import Terminal from '~icons/keyline-icons/terminal-two-tone';

let { enrollment }: { enrollment: MachineEnrollment } = $props();

const created = $derived(enrollment.created);
const windowsOffered = $derived(offersWindows(created));
let platform = $state<InstallPlatform>(InstallPlatform.Linux);
const windows = $derived(
	windowsOffered && platform === InstallPlatform.Windows
);
</script>

{#snippet createCommandAction()}
	<Chip
		variant={enrollment.create.isError ? 'secondary' : 'primary'}
		leftIcon={enrollment.create.isError ? undefined : Terminal}
		loading={enrollment.create.isPending}
		onclick={enrollment.createDefault}
	>
		{enrollment.create.isError ? 'Try again' : 'Create install command'}
	</Chip>
{/snippet}

{#if created}
	{#if windowsOffered}
		<ChipSwitch
			aria-label="Machine operating system"
			size="compact"
			options={INSTALL_PLATFORM_OPTIONS}
			bind:value={platform}
		/>
	{/if}
	{#if windows}
		<Notice
			tone="warning"
			title="Windows is in beta"
			description="Paste the command into PowerShell on a Windows 11 PC and approve the administrator prompt."
		/>
	{/if}
	<ChipCopyInput
		class="font-mono"
		value={installCommandFor(created, platform)}
		copyLabel="Copy command"
		aria-label={windows ? 'Windows install command' : 'Install command'}
	/>
	{#if created.expiresAt}
		<p class="text-(--text-muted) text-sm">
			{created.singleUse ? 'Enrolls one machine' : 'Enrolls a fleet'}
			· Expires
			<Timestamp value={created.expiresAt} />
		</p>
	{/if}
{:else if !enrollment.canWrite}
	<Notice
		title="Ask a member who manages machines and API keys to add a machine"
	/>
{:else if enrollment.create.isError}
	<Notice
		tone="error"
		title="Couldn't create an install command"
		action={createCommandAction}
	/>
{:else}
	<div>{@render createCommandAction()}</div>
{/if}

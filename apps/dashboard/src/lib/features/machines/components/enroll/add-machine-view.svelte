<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { getPublicConfig, getWebsiteLinks } from '#lib/api/public-config.ts';
import PageColumn from '#lib/components/page/page-column.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { WELL_FOOTER_LINK_CLASS } from '#lib/features/billing/lib/overview/well-footer-link.ts';
import { addMachineDescription } from '#lib/features/machines/lib/enroll/install-platform.ts';
import { MachineEnrollment } from '#lib/features/machines/state/machine-enrollment.svelte.ts';
import { Path } from '#lib/routing/paths.ts';
import { resolve } from '$app/paths';
import ArrowUpRight from '~icons/keyline-icons/arrow-up-right-two-tone';
import KeyRound from '~icons/keyline-icons/key-round-two-tone';
import EnrollmentStepper from './enrollment-stepper.svelte';

const enrollment = new MachineEnrollment();
const { docsHref } = getWebsiteLinks();
const { windowsMachinesEnabled } = getPublicConfig();
</script>

{#snippet footer()}
	{#if enrollment.canWrite}
		<Chip
			variant="ghost"
			size="compact"
			class={WELL_FOOTER_LINK_CLASS}
			leftIcon={KeyRound}
			onclick={enrollment.openKeys}
		>
			Manage enrollment keys
		</Chip>
	{/if}
	<Chip
		variant="ghost"
		size="compact"
		class={WELL_FOOTER_LINK_CLASS}
		rightIcon={ArrowUpRight}
		href={docsHref}
		target="_blank"
		rel="noopener noreferrer"
	>
		Hosting docs
	</Chip>
{/snippet}

<PageColumn
	title="Add a machine"
	back={{ label: 'Machines', href: resolve(Path.MACHINES) }}
>
	<EnrollmentStepper
		{enrollment}
		title="Add a machine"
		description={addMachineDescription(windowsMachinesEnabled)}
		{footer}
	/>
</PageColumn>

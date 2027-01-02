<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { SECOND_FACTOR_PURPOSE } from '#lib/api/auth/second-factor.ts';
import { secondFactorStepUp } from '#lib/api/auth/second-factor-step-up.svelte.ts';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import PageColumn from '#lib/components/page/page-column.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ShieldCheck from '~icons/keyline-icons/shield-check-two-tone';
</script>

<svelte:head>
	<title>Admin · Snapflow</title>
</svelte:head>

<PageColumn title="Admin">
	<EmptyState
		icon={ShieldCheck}
		title="Verify it’s you"
		description="Administrator pages need a session verified with an authenticator app or a passkey."
	>
		{#snippet actions()}
			<Chip
				variant="secondary"
				disabled={secondFactorStepUp.active}
				onclick={() =>
					void secondFactorStepUp.request(SECOND_FACTOR_PURPOSE.ADMIN)}
			>
				Verify
			</Chip>
		{/snippet}
	</EmptyState>
</PageColumn>

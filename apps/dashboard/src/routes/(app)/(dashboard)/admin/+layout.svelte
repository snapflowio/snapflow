<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { watch } from 'runed';
import { SECOND_FACTOR_PURPOSE } from '#lib/api/auth/second-factor.ts';
import { secondFactorStepUp } from '#lib/api/auth/second-factor-step-up.svelte.ts';
import AdminVerificationRequired from '#lib/features/admin/components/admin-verification-required.svelte';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import type { LayoutProps } from './$types';

let { children }: LayoutProps = $props();

const auth = getAuth();
const verified = $derived(
	Boolean(auth.session?.session.secondFactorVerifiedAt)
);

watch(
	() => verified,
	(isVerified) => {
		if (!isVerified) {
			void secondFactorStepUp.request(SECOND_FACTOR_PURPOSE.ADMIN);
		}
	}
);
</script>

{#if verified}
	{@render children()}
{:else}
	<AdminVerificationRequired />
{/if}

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { mountConsent } from '@snapflow/consent';
import { watch } from 'runed';
import { onMount } from 'svelte';
import { SECOND_FACTOR_PURPOSE } from '#lib/api/auth/second-factor.ts';
import { secondFactorStepUp } from '#lib/api/auth/second-factor-step-up.svelte.ts';
import { getPublicConfig } from '#lib/api/public-config.ts';
import UnsavedChangesGuard from '#lib/components/settings/unsaved-changes-guard.svelte';
import ModalHost from '#lib/components/ui/modal/modal-host.svelte';
import { presentStepUps } from '#lib/features/auth/lib/step-up.ts';
import { AuthState, setAuth } from '#lib/features/auth/state/auth.svelte.ts';
import type { LayoutProps } from './$types';

let { children }: LayoutProps = $props();

const auth = setAuth(new AuthState());
presentStepUps();

watch(
	() => auth.awaitsSecondFactor,
	(awaits) => {
		if (awaits) void secondFactorStepUp.request(SECOND_FACTOR_PURPOSE.SIGN_IN);
	}
);

const { analytics } = getPublicConfig();

onMount(() =>
	mountConsent({
		analytics: analytics && { ...analytics, sessionRecording: true },
	})
);
</script>

<UnsavedChangesGuard>{@render children()}</UnsavedChangesGuard>
<ModalHost />

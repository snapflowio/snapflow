<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { AUTO_TOP_UP_TURN_OFF_LINK } from '@snapflow/schemas/billing/constants/consumer-statements.constants';
import AuthLayout from '#lib/features/auth/components/layout/auth-layout.svelte';
import AutoTopUpTurnOff from '#lib/features/billing/components/funding/auto-top-up-turn-off.svelte';
import { page } from '$app/state';

const token = $derived(
	page.url.searchParams.get(AUTO_TOP_UP_TURN_OFF_LINK.TOKEN_PARAMETER)
);
</script>

<svelte:head>
	<title>Turn off auto top-up · Snapflow</title>
</svelte:head>

<AuthLayout>
	<AutoTopUpTurnOff {token} />
</AuthLayout>

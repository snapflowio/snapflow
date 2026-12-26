<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { onMount } from 'svelte';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import Spinner from '#lib/components/ui/spinner.svelte';
import { TRACKING_CLOSE_HINT } from '#lib/features/wallet/lib/wallet-transaction.ts';

onMount(() => announcer.announce(TRACKING_CLOSE_HINT));
</script>

<div
	class="flex items-center gap-x-3 rounded-lg bg-surface-3 px-3 py-2.5 text-(--text-muted) text-sm"
>
	<Spinner label="Sending" />
	<span>{TRACKING_CLOSE_HINT}</span>
</div>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';

interface ResourceSizeFieldsProps {
	field: Snippet<['cpu' | 'memoryGiB' | 'diskGiB', Snippet]>;
}
</script>

<script lang="ts">
import TextField from '#lib/components/form/text-field.svelte';
import { cores, gibibytes } from '#lib/components/form/unit-adornments.svelte';

let { field }: ResourceSizeFieldsProps = $props();
</script>

{#snippet cpu()}
	<TextField
		label="CPU"
		width="short"
		inputmode="numeric"
		endAdornment={cores}
	/>
{/snippet}

{#snippet memory()}
	<TextField
		label="Memory"
		width="short"
		inputmode="numeric"
		endAdornment={gibibytes}
	/>
{/snippet}

{#snippet disk()}
	<TextField
		label="Disk"
		width="short"
		inputmode="numeric"
		endAdornment={gibibytes}
	/>
{/snippet}

{@render field('cpu', cpu)}
{@render field('memoryGiB', memory)}
{@render field('diskGiB', disk)}

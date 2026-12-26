<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import TextField from '#lib/components/form/text-field.svelte';
import { seconds } from '#lib/components/form/unit-adornments.svelte';

let { noun }: { noun: string } = $props();
</script>

<TextField
	label="Stop grace period"
	width="medium"
	inputmode="numeric"
	placeholder="Default"
	endAdornment={seconds}
	hint={`The ${noun} is killed when it is still running after this.`}
/>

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

interface MaxPriceFieldProps {
	hint?: string;
	placeholder?: string;
}

let { hint, placeholder = 'No limit' }: MaxPriceFieldProps = $props();
</script>

<TextField
	label="Max $/h"
	width="short"
	inputmode="decimal"
	{placeholder}
	{hint}
/>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { TemplatePresentation } from '@snapflow/api-client';

interface TemplateInstructionsProps {
	instructions: TemplatePresentation['instructions'];
}

let { instructions }: TemplateInstructionsProps = $props();
</script>

<ol
	class="flex list-decimal flex-col gap-2 pl-5 text-(--text-muted) text-sm marker:text-(--text-subtle)"
>
	{#each instructions as instruction (instruction)}
		<li class="text-pretty">{instruction}</li>
	{/each}
</ol>

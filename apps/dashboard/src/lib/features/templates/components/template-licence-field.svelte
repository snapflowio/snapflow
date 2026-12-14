<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
import FieldError from '#lib/components/form/field-error.svelte';
import { useFieldContext } from '#lib/components/form/form-context.ts';
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import type { RequiredTemplateLicence } from '#lib/features/templates/lib/template-licences.ts';

interface TemplateLicenceFieldProps {
	licence: RequiredTemplateLicence;
	disabled?: boolean;
}

let { licence, disabled = false }: TemplateLicenceFieldProps = $props();

const field = useFieldContext<boolean>();
const errorId = $props.id();
</script>

<div class="flex flex-col gap-2">
	<LabeledCheckbox
		checked={field.state.value}
		{disabled}
		onCheckedChange={field.handleChange}
	>
		{licence.acceptance.statement}
	</LabeledCheckbox>
	<a
		href={licence.url}
		target="_blank"
		rel="noopener noreferrer"
		class="ml-6 inline-flex w-fit items-center gap-1 rounded-sm text-(--text-muted) text-sm outline-none transition-colors duration-(--motion-quick) hover-hover:text-(--text-primary) focus-visible:focus-ring"
	>
		{licence.name}
		<ArrowUpRight class="size-3.5" />
	</a>
	<FieldError id={errorId} class="ml-6" errors={field.state.meta.errors} />
</div>

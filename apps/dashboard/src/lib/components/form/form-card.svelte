<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { EventHandler } from 'svelte/elements';
import type { SectionCardProps } from '#lib/components/detail/section-card.svelte';

interface FormCardProps extends Omit<SectionCardProps, 'footer'> {
	canSave: boolean;
	saveLabel?: string;
	saveUnchanged?: boolean;
	onsubmit: EventHandler<SubmitEvent, HTMLFormElement>;
}
</script>

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import { useUnsavedChanges } from '#lib/components/settings/unsaved-changes.svelte.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { useFormContext } from './form-context.ts';

let {
	canSave,
	saveLabel = 'Save',
	saveUnchanged = false,
	body = 'flush',
	onsubmit,
	children,
	...card
}: FormCardProps = $props();

const form = useFormContext();
const dirty = form.useSelector(
	({ isDefaultValue, isSubmitting }) => !(isDefaultValue || isSubmitting)
);

useUnsavedChanges(() => ({
	dirty: dirty.current,
	discard: () => form.reset(),
}));
</script>

{#snippet footer()}
	<form.Subscribe
		selector={(state) => [state.isDefaultValue, state.isSubmitting] as const}
	>
		{#snippet children([pristine, submitting])}
			{#if !pristine}
				<Chip
					variant="ghost"
					disabled={submitting}
					onclick={() => form.reset()}
				>
					Discard
				</Chip>
			{/if}
			<Chip
				type="submit"
				variant="primary"
				loading={submitting}
				disabled={(pristine && !saveUnchanged) || submitting}
			>
				{saveLabel}
			</Chip>
		{/snippet}
	</form.Subscribe>
{/snippet}

<form novalidate {onsubmit}>
	<SectionCard {...card} {body} footer={canSave ? footer : undefined}>
		<fieldset disabled={!canSave} class="contents">
			{@render children()}
		</fieldset>
	</SectionCard>
</form>

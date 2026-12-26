<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import * as z from 'zod';

export interface NewServiceIdentity {
	name: string;
	appName: string | undefined;
	generateDomain?: boolean;
}

interface NewServiceFormProps {
	title: string;
	description: string;
	submitLabel: string;
	offersDomain?: boolean;
	onCreate: (identity: NewServiceIdentity) => Promise<void>;
}

const newServiceFormSchema = z.object({
	name: z.string().trim().min(1, 'Name is required'),
	appName: z.string(),
	generateDomain: z.boolean(),
});

const APP_NAME_HINT =
	'The address of the service on the environment network. A random suffix is added.';
</script>

<script lang="ts">
import { appNameBase } from '@snapflow/schemas/service/utils/app-name.util';
import { revalidateLogic } from '@tanstack/svelte-form';
import SectionCard from '#lib/components/detail/section-card.svelte';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FieldGrid from '#lib/components/form/field-grid.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import { FREE_DOMAIN_FIELD } from '#lib/features/domains/lib/domain-form.ts';

let {
	title,
	description,
	submitLabel,
	offersDomain = false,
	onCreate,
}: NewServiceFormProps = $props();

const form = createAppForm(() => ({
	defaultValues: { name: '', appName: '', generateDomain: offersDomain },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: newServiceFormSchema },
	onSubmit: async ({ value }) => {
		await submitMutation(() =>
			onCreate({
				name: value.name.trim(),
				appName: value.appName.trim() || undefined,
				...(offersDomain && { generateDomain: value.generateDomain }),
			})
		);
	},
}));
const name = form.useSelector((state) => state.values.name.trim());
</script>

{#snippet footer()}
	<form.SubmitButton>{submitLabel}</form.SubmitButton>
{/snippet}

<form.AppForm>
	<form
		novalidate
		class="w-full max-w-[920px]"
		onsubmit={formSubmitHandler(form)}
	>
		<SectionCard {title} {description} {footer}>
			<FieldGrid>
				<form.AppField name="name">
					{#snippet children(field)}
						<field.TextField
							label="Name"
							placeholder="Frontend"
							autocomplete="off"
						/>
					{/snippet}
				</form.AppField>
				<form.AppField name="appName">
					{#snippet children(field)}
						<field.TextField
							label="App name (optional)"
							monospace
							placeholder={name.current ? appNameBase(name.current) : 'my-app'}
							autocomplete="off"
							hint={APP_NAME_HINT}
						/>
					{/snippet}
				</form.AppField>
			</FieldGrid>
			{#if offersDomain}
				<form.AppField name="generateDomain">
					{#snippet children(field)}
						<field.SwitchField {...FREE_DOMAIN_FIELD} />
					{/snippet}
				</form.AppField>
			{/if}
		</SectionCard>
	</form>
</form.AppForm>

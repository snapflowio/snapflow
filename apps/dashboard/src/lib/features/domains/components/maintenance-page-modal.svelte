<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type {
	SaveServiceMaintenance,
	ServiceMaintenance,
} from '@snapflow/api-client';
import {
	maintenanceHtmlFits,
	SERVICE_MAINTENANCE_MESSAGES,
} from '@snapflow/schemas/service/constants/service-maintenance.constants';
import * as z from 'zod';

interface MaintenancePageModalProps {
	maintenance: ServiceMaintenance;
	onSave: (body: SaveServiceMaintenance) => Promise<unknown>;
}

const formSchema = z.object({
	html: z
		.string()
		.trim()
		.nonempty('Add the HTML of the page')
		.refine(maintenanceHtmlFits, SERVICE_MAINTENANCE_MESSAGES.HTML_TOO_LARGE),
});

const DESCRIPTION =
	'One HTML document of at most 32 KiB. Put styles and images inside it, because your service does not answer while the page is shown.';
const PLACEHOLDER =
	'<!doctype html>\n<html>\n  <body>\n    <h1>Back soon</h1>\n  </body>\n</html>\n';
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import CodeEditor from '#lib/components/code-editor/code-editor.svelte';
import { CodeEditorLanguage } from '#lib/components/code-editor/code-editor.svelte.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FieldError from '#lib/components/form/field-error.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

let { maintenance, onSave }: MaintenancePageModalProps = $props();

const modal = useModal();

const errorId = $props.id();
const form = createAppForm(() => ({
	defaultValues: { html: maintenance.html ?? '' },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: formSchema },
	onSubmit: async ({ value }) => {
		const saved = await submitMutation(() =>
			onSave({ html: value.html.trim() })
		);
		if (saved) modal.settle();
	},
}));
const isDefault = form.useSelector((state) => state.isDefaultValue);
const submitting = form.useSelector((state) => state.isSubmitting);

modal.guard({
	pending: () => submitting.current,
	dirty: () => !isDefault.current,
});
</script>

<ModalHeader>Maintenance page</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="text-pretty text-(--text-muted) text-sm">{DESCRIPTION}</p>
			<form.AppField name="html">
				{#snippet children(field)}
					<div class="flex min-h-0 flex-1 flex-col gap-2">
						<CodeEditor
							bind:value={() => field.state.value, field.handleChange}
							language={CodeEditorLanguage.Html}
							ariaLabel="HTML of the maintenance page"
							describedBy={field.state.meta.errors.length > 0
								? errorId
								: undefined}
							invalid={field.state.meta.errors.length > 0}
							placeholder={PLACEHOLDER}
							class="min-h-96 flex-1"
						/>
						<FieldError id={errorId} errors={field.state.meta.errors} />
					</div>
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>Save</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>

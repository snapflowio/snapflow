<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ModalResult } from '#lib/components/ui/modal/modal-entry.svelte.ts';

export const TemplateSheetResult = {
	Created: 'created',
} as const;

export type TemplateSheetResult =
	(typeof TemplateSheetResult)[keyof typeof TemplateSheetResult];

interface TemplateSheetProps extends ModalResult<TemplateSheetResult> {
	projectId: string;
	environmentId: string;
	templateId: string;
}

const SHEET_TITLE = 'Template';
const NO_DEPLOY_REASON =
	'You need write access to services, environment variables and domains';
</script>

<script lang="ts">
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	deployTemplateMutationOptions,
	templateQueryOptions,
} from '#lib/api/templates.ts';
import QueryView from '#lib/components/feedback/query-view.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import {
	ServicePage,
	servicePageHref,
} from '#lib/features/services/lib/navigation/service-routes.ts';
import { TEMPLATE_DEPLOY_PERMISSION } from '#lib/features/templates/lib/template-gallery.ts';
import { goto } from '$app/navigation';
import TemplateBookmarkButton from './template-bookmark-button.svelte';
import TemplateDetails from './template-details.svelte';

let { projectId, environmentId, templateId }: TemplateSheetProps = $props();

const permission = getOrganizationPermission();
const canDeploy = $derived(permission.can(TEMPLATE_DEPLOY_PERMISSION));

const modal = useModal<TemplateSheetResult>();
const id = $props.id();
const templateQuery = createQuery(() => templateQueryOptions(templateId));
const deploy = createMutation(() => deployTemplateMutationOptions());

let name = $state('');

const template = $derived(templateQuery.data);

modal.guard({
	pending: () => deploy.isPending,
	dirty: () => name !== '',
});

function create(event: SubmitEvent): void {
	event.preventDefault();
	if (!(template && canDeploy) || deploy.isPending) return;
	deploy.mutate(
		{ templateId, body: { environmentId, name: name.trim() || undefined } },
		{
			onSuccess: (compose) => {
				modal.settle(TemplateSheetResult.Created);
				void goto(servicePageHref(compose, projectId, ServicePage.General));
			},
		}
	);
}
</script>

<ModalHeader>
	{template?.name ?? SHEET_TITLE}
	{#snippet actions()}
		{#if template}
			<TemplateBookmarkButton
				templateId={template.id}
				name={template.name}
				bookmarked={template.bookmarked}
			/>
		{/if}
	{/snippet}
</ModalHeader>
<form class="contents" onsubmit={create}>
	<ModalBody>
		<QueryView
			query={templateQuery}
			errorMessage="Couldn't load the template"
			loadingMessage="Loading template"
		>
			{#snippet children(loaded)}
				<TemplateDetails template={loaded} />
				<ModalField
					label="Service name (optional)"
					for={`${id}-name`}
					hint="Creates the service without starting it. Deploy it from its page."
					hintId={`${id}-name-hint`}
				>
					<ChipInput
						id={`${id}-name`}
						bind:value={name}
						placeholder={loaded.name}
						autocomplete="off"
						aria-describedby={`${id}-name-hint`}
						disabled={!canDeploy}
					/>
				</ModalField>
			{/snippet}
		</QueryView>
	</ModalBody>
	<ModalFooter>
		{#snippet primary()}
			<Chip
				type="submit"
				variant="primary"
				loading={deploy.isPending}
				disabled={!template}
				disabledReason={canDeploy ? undefined : NO_DEPLOY_REASON}
			>
				Create service
			</Chip>
		{/snippet}
	</ModalFooter>
</form>

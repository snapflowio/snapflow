<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServicePort } from '@snapflow/api-client';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

interface ServicePortModalProps {
	detail: ServiceDetail;
	port: ServicePort | null;
}

const PUBLISHED_PORT_HINT =
	'Preferred public port. A free one is assigned when it is empty or taken.';
const TARGET_PORT_HINT = 'Port the service listens on inside its container.';
const COMPOSE_TARGET_PORT_HINT = `${TARGET_PORT_HINT} One that is not in the Compose file works after the next deploy.`;
</script>

<script lang="ts">
import { SERVICE_PORT_DEFAULTS } from '@snapflow/schemas/service/constants/service-port.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import {
	createServicePortMutationOptions,
	updateServicePortMutationOptions,
} from '#lib/api/services/networking.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FieldGrid from '#lib/components/form/field-grid.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import ComposeServiceField from '#lib/features/services/components/compose-service-field.svelte';
import {
	PORT_PROTOCOL_OPTIONS,
	servicePortFormSchema,
} from '#lib/features/services/lib/forms/advanced-forms.ts';
import { composeServiceNameValue } from '#lib/features/services/lib/forms/compose-service-name.ts';
import { toOptionalNumber } from '#lib/utils/format.ts';

let { detail, port }: ServicePortModalProps = $props();

const modal = useModal();

const create = createMutation(() =>
	createServicePortMutationOptions(detail.serviceId)
);
const update = createMutation(() => updateServicePortMutationOptions());

const form = createAppForm(() => ({
	defaultValues: {
		publishedPort: port ? String(port.publishedPort) : '',
		targetPort: port ? String(port.targetPort) : '',
		serviceName: composeServiceNameValue(detail, port?.serviceName),
		protocol: port?.protocol ?? SERVICE_PORT_DEFAULTS.PROTOCOL,
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: servicePortFormSchema },
	onSubmit: async ({ value }) => {
		const body = {
			publishedPort: toOptionalNumber(value.publishedPort),
			targetPort: Number(value.targetPort),
			protocol: value.protocol,
			serviceName: value.serviceName ?? undefined,
		};
		const saved = await submitMutation(() =>
			port ? update.mutateAsync({ port, body }) : create.mutateAsync(body)
		);
		if (saved) modal.settle();
	},
}));
const isDefaultValue = form.useSelector((state) => state.isDefaultValue);
const isSubmitting = form.useSelector((state) => state.isSubmitting);
modal.guard({
	pending: () => isSubmitting.current,
	dirty: () => !isDefaultValue.current,
});
</script>

<ModalHeader>{port ? 'Update port' : 'Add port'}</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			{#if detail.isCompose}
				<form.AppField name="serviceName">
					{#snippet children()}
						<ComposeServiceField
							composeId={detail.serviceId}
							hint="The container that receives the traffic."
						/>
					{/snippet}
				</form.AppField>
			{/if}
			<FieldGrid>
				<form.AppField name="publishedPort">
					{#snippet children(field)}
						<field.TextField
							label="Published port"
							inputmode="numeric"
							placeholder="Automatic"
							hint={PUBLISHED_PORT_HINT}
						/>
					{/snippet}
				</form.AppField>
				<form.AppField name="targetPort">
					{#snippet children(field)}
						<field.TextField
							label="Target port"
							inputmode="numeric"
							placeholder="25565"
							hint={detail.isCompose
								? COMPOSE_TARGET_PORT_HINT
								: TARGET_PORT_HINT}
						/>
					{/snippet}
				</form.AppField>
			</FieldGrid>
			<form.AppField name="protocol">
				{#snippet children(field)}
					<field.SelectField label="Protocol" options={PORT_PROTOCOL_OPTIONS} />
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton
					>{port ? 'Update port' : 'Add port'}</form.SubmitButton
				>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>

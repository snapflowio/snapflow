<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Database } from '@snapflow/api-client';

interface ExternalPortCardProps {
	database: Database;
	canWrite: boolean;
}

const CLOSED_DESCRIPTION =
	'Closed. Only services in the same environment reach this database.';
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { saveDatabaseExternalPortMutationOptions } from '#lib/api/databases.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import SettingsNote from '#lib/components/settings/settings-note.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import Notice from '#lib/components/ui/notice.svelte';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import { externalPortFormSchema } from '#lib/features/databases/lib/database-forms.ts';
import {
	DATABASE_TLS_COPY,
	DatabaseTlsState,
	databaseTlsState,
	TLS_NOT_SERVED_NOTICE,
} from '#lib/features/databases/lib/database-tls.ts';
import { APPLIES_NOW_NOTE } from '#lib/features/services/lib/service-settings.ts';

let { database, canWrite }: ExternalPortCardProps = $props();

const save = createMutation(() =>
	saveDatabaseExternalPortMutationOptions(database.id)
);
const close = createMutation(() =>
	saveDatabaseExternalPortMutationOptions(database.id)
);
const open = $derived(database.externalPort !== null);
const tlsState = $derived(databaseTlsState(database));
const tls = $derived(DATABASE_TLS_COPY[tlsState]);

const form = createAppForm(() => ({
	defaultValues: {
		externalPort: String(database.externalPort ?? database.internalPort),
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: externalPortFormSchema },
	onSubmit: async ({ value, formApi }) => {
		const requested = Number(value.externalPort);
		await submitMutation(async () => {
			const { externalPort } = await save.mutateAsync({
				externalPort: requested,
			});
			formApi.reset({ externalPort: String(externalPort) });
			toast.success(`Public port ${externalPort} is open`, {
				description:
					externalPort === requested
						? undefined
						: `Port ${requested} is not available, so another one was reserved.`,
			});
		});
	},
}));

function confirmClose(): void {
	void confirm({
		title: 'Close public port',
		text: 'Connections from the internet drop and the port is released. Services in the same environment keep working.',
		confirmLabel: 'Close port',
		tone: ConfirmTone.Danger,
		action: async () => {
			await close.mutateAsync({ externalPort: null });
			toast.success('Public port closed');
		},
	});
}
</script>

{#snippet tlsBadge()}
	<Badge size="sm" variant={tls.badgeVariant}>{tls.badge}</Badge>
{/snippet}

{#snippet footer()}
	{#if open}
		<Chip variant="destructive-secondary" onclick={confirmClose}>
			Close port
		</Chip>
	{/if}
	<form.SubmitButton>{open ? 'Change port' : 'Open port'}</form.SubmitButton>
{/snippet}

<form.AppForm>
	<form novalidate onsubmit={formSubmitHandler(form)}>
		<SectionCard
			title="Public port"
			description={open
				? `Port ${database.externalPort} is open to the internet.`
				: CLOSED_DESCRIPTION}
			footerNote={APPLIES_NOW_NOTE}
			accessory={tlsBadge}
			body="flush"
			footer={canWrite ? footer : undefined}
		>
			<fieldset disabled={!canWrite} class="contents">
				<SettingsRows>
					<SettingsNote>
						<Notice
							tone="warning"
							announce={false}
							title={open
								? 'Anyone on the internet can try to sign in.'
								: 'Opening a port lets anyone on the internet try to sign in.'}
							description={tls.advice}
						/>
					</SettingsNote>
					{#if tlsState === DatabaseTlsState.NotServed}
						<SettingsNote>
							<Notice
								tone="warning"
								announce={false}
								{...TLS_NOT_SERVED_NOTICE}
							/>
						</SettingsNote>
					{/if}
					<form.AppField name="externalPort">
						{#snippet children(field)}
							<field.TextField
								label="Port"
								width="short"
								inputmode="numeric"
								autocomplete="off"
								hint="When this port is not available, Snapflow reserves another one."
							/>
						{/snippet}
					</form.AppField>
				</SettingsRows>
			</fieldset>
		</SectionCard>
	</form>
</form.AppForm>

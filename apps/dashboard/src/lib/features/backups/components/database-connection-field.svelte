<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { DatabaseConnection } from '#lib/features/backups/lib/database-connection.ts';

interface DatabaseConnectionFieldProps {
	composeId: string;
	onDatabaseChange: (databaseName: string) => void;
}

const SIGN_IN_DESCRIPTION =
	'By default, Snapflow signs in with the user and password from the variables of the container.';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import {
	composeDatabasesQueryOptions,
	composeServicesQueryOptions,
} from '#lib/api/compose.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FieldError from '#lib/components/form/field-error.svelte';
import FieldGrid from '#lib/components/form/field-grid.svelte';
import { useFieldContext } from '#lib/components/form/form-context.ts';
import { DUMPABLE_ENGINE_OPTIONS } from '#lib/features/backups/lib/database-connection.ts';
import { DATABASE_ENGINE_LABEL } from '#lib/features/services/lib/database-engine.ts';

let { composeId, onDatabaseChange }: DatabaseConnectionFieldProps = $props();

const errorId = $props.id();
const field = useFieldContext<DatabaseConnection>();
const servicesQuery = createQuery(() => composeServicesQueryOptions(composeId));
const databasesQuery = createQuery(() =>
	composeDatabasesQueryOptions(composeId)
);
const databases = $derived(databasesQuery.data ?? []);

const form = createAppForm(() => ({
	defaultValues: field.state.value,
	listeners: {
		onChange: ({ formApi }) => field.handleChange(formApi.state.values),
	},
}));
const values = form.useSelector((state) => state.values);
const recognised = $derived(
	databases.some(
		({ serviceName }) => serviceName === values.current.serviceName
	)
);
const services = $derived.by(() => {
	const options = (servicesQuery.data?.services ?? []).map(
		({ name, image }) => {
			const database = databases.find(
				({ serviceName }) => serviceName === name
			);
			return {
				value: name,
				label: name,
				description: database
					? DATABASE_ENGINE_LABEL[database.engine]
					: (image ?? undefined),
			};
		}
	);
	const { serviceName } = field.state.value;
	return !serviceName || options.some(({ value }) => value === serviceName)
		? options
		: [...options, { value: serviceName, label: serviceName }];
});
const pending = $derived(servicesQuery.isPending || databasesQuery.isPending);

function chooseService(serviceName: string): void {
	const database = databases.find((item) => item.serviceName === serviceName);
	form.setFieldValue('engine', database?.engine ?? '');
	form.setFieldValue('customSignIn', false);
	form.setFieldValue('databaseUser', '');
	form.setFieldValue('databasePassword', '');
	form.setFieldValue('passwordSaved', false);
	onDatabaseChange(database?.databaseName ?? '');
}
</script>

<div class="flex flex-col gap-4">
	<FieldGrid>
		<form.AppField
			name="serviceName"
			listeners={{ onChange: ({ value }) => chooseService(value) }}
		>
			{#snippet children(child)}
				<child.SelectField
					label="Compose service"
					options={services}
					placeholder={pending
						? 'Reading the Compose file...'
						: 'Choose a service'}
					disabled={pending}
					hint={servicesQuery.error?.message ??
						databasesQuery.error?.message ??
						'The container that runs the database.'}
				/>
			{/snippet}
		</form.AppField>
		{#if values.current.serviceName && !recognised}
			<form.AppField name="engine">
				{#snippet children(child)}
					<child.SelectField
						label="Database type"
						options={DUMPABLE_ENGINE_OPTIONS}
						placeholder="Choose a type"
						hint="Snapflow doesn't recognize this image."
					/>
				{/snippet}
			</form.AppField>
		{/if}
	</FieldGrid>
	<form.AppField name="customSignIn">
		{#snippet children(child)}
			<child.SwitchField
				label="Use another user"
				description={SIGN_IN_DESCRIPTION}
			/>
		{/snippet}
	</form.AppField>
	{#if values.current.customSignIn}
		<FieldGrid>
			<form.AppField name="databaseUser">
				{#snippet children(child)}
					<child.TextField
						label="User (optional)"
						monospace
						autocomplete="off"
						placeholder="Default user"
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="databasePassword">
				{#snippet children(child)}
					<child.TextField
						label="Password"
						secret
						autocomplete="new-password"
						hint={values.current.passwordSaved
							? 'Saved. Enter a new one to replace it.'
							: undefined}
					/>
				{/snippet}
			</form.AppField>
		</FieldGrid>
	{/if}
	<FieldError id={errorId} errors={field.state.meta.errors} />
</div>

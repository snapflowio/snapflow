<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { DatabaseEngine, SqldNode } from '@snapflow/api-client';

interface NewDatabaseViewProps {
	projectId: string;
	environmentId: string;
	engine: DatabaseEngine;
}

const APP_NAME_HINT =
	'The address of the database on the environment network. A random suffix is added.';
const SQLD_NODE_OPTIONS = [
	{ value: SqldNode.Primary, label: 'Primary' },
	{ value: SqldNode.Replica, label: 'Replica' },
];
</script>

<script lang="ts">
import { LIBSQL_PORTS } from '@snapflow/schemas/database/constants/database-engine.constants';
import { appNameBase } from '@snapflow/schemas/service/utils/app-name.util';
import { VOLUME_SIZE_LIMITS } from '@snapflow/schemas/volume/constants/volume.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { createDatabaseMutationOptions } from '#lib/api/databases.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FieldGrid from '#lib/components/form/field-grid.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import { gibibytes } from '#lib/components/form/unit-adornments.svelte';
import {
	createDatabaseBody,
	engineProfile,
	newDatabaseFormSchema,
	newDatabaseFormValues,
} from '#lib/features/databases/lib/database-forms.ts';
import NewServicePage from '#lib/features/environments/components/new-service-page.svelte';
import { DATABASE_ENGINE_LABEL } from '#lib/features/services/lib/database-engine.ts';
import { serviceHref } from '#lib/features/services/lib/navigation/service-routes.ts';
import { goto } from '$app/navigation';
import PasswordField from './credentials/password-field.svelte';

let { projectId, environmentId, engine }: NewDatabaseViewProps = $props();

const create = createMutation(() => createDatabaseMutationOptions());
const label = $derived(DATABASE_ENGINE_LABEL[engine]);
const profile = $derived(engineProfile(engine));
const initialValues = $derived(newDatabaseFormValues(engine));

const form = createAppForm(() => ({
	defaultValues: initialValues,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: newDatabaseFormSchema(engine) },
	onSubmit: async ({ value }) => {
		await submitMutation(async () => {
			const database = await create.mutateAsync(
				createDatabaseBody(engine, environmentId, value)
			);
			await goto(serviceHref(database, projectId));
		});
	},
}));
const values = form.useSelector((state) => state.values);
</script>

<NewServicePage
	{projectId}
	{environmentId}
	title={label}
	description={`Run a ${label} database with its own data volume.`}
>
	<form.AppForm>
		<form
			novalidate
			class="flex w-full max-w-[920px] flex-col gap-6"
			onsubmit={formSubmitHandler(form)}
		>
			{#snippet footer()}
				<form.SubmitButton>Create database</form.SubmitButton>
			{/snippet}
			<SectionCard
				title="Database"
				description="The name your team sees and the version to run."
			>
				<FieldGrid>
					<form.AppField name="name">
						{#snippet children(field)}
							<field.TextField
								label="Name"
								placeholder={label}
								autocomplete="off"
							/>
						{/snippet}
					</form.AppField>
					<form.AppField name="appName">
						{#snippet children(field)}
							<field.TextField
								label="App name (optional)"
								monospace
								placeholder={appNameBase(values.current.name.trim() || label)}
								autocomplete="off"
								hint={APP_NAME_HINT}
							/>
						{/snippet}
					</form.AppField>
				</FieldGrid>
				<form.AppField name="image">
					{#snippet children(field)}
						<field.TextField
							label="Image"
							monospace
							autocomplete="off"
							placeholder={profile.image}
							hint="The tag sets the version."
						/>
					{/snippet}
				</form.AppField>
				<form.AppField name="dataVolumeGiB">
					{#snippet children(field)}
						<field.TextField
							label="Data volume size"
							width="short"
							inputmode="numeric"
							autocomplete="off"
							placeholder={String(VOLUME_SIZE_LIMITS.DEFAULT_GIB)}
							endAdornment={gibibytes}
							hint="You can make it larger later, but not smaller."
						/>
					{/snippet}
				</form.AppField>
				<form.AppField name="description">
					{#snippet children(field)}
						<field.TextareaField
							label="Description (optional)"
							placeholder="What this database is for"
						/>
					{/snippet}
				</form.AppField>
				{#if engine === DatabaseEngine.Mongo}
					<form.AppField name="replicaSets">
						{#snippet children(field)}
							<field.SwitchField
								label="Replica set"
								description="Runs a replica set with one member. Transactions and change streams need it."
							/>
						{/snippet}
					</form.AppField>
				{:else if engine === DatabaseEngine.Libsql}
					<form.AppField name="sqldNode">
						{#snippet children(field)}
							<field.SelectField
								label="Role"
								options={SQLD_NODE_OPTIONS}
								hint="A replica copies the data of a primary and serves reads."
							/>
						{/snippet}
					</form.AppField>
					{#if values.current.sqldNode === SqldNode.Replica}
						<form.AppField name="sqldPrimaryUrl">
							{#snippet children(field)}
								<field.TextField
									label="Primary URL"
									monospace
									autocomplete="off"
									placeholder={`http://libsql-x8k2pq:${LIBSQL_PORTS.GRPC}`}
									hint={`The app name of the primary with port ${LIBSQL_PORTS.GRPC}, without credentials.`}
								/>
							{/snippet}
						</form.AppField>
					{/if}
					<form.AppField name="enableNamespaces">
						{#snippet children(field)}
							<field.SwitchField
								label="Namespaces"
								description="Serves several databases from this one server."
							/>
						{/snippet}
					</form.AppField>
				{/if}
			</SectionCard>
			<SectionCard
				title="Credentials"
				description={profile.fixedUser
					? `${label} signs in with the user ${profile.user}.`
					: 'You can change the password later, but not the names.'}
				{footer}
			>
				{#if !profile.fixedUser}
					<FieldGrid>
						{#if profile.databaseName !== null}
							<form.AppField name="databaseName">
								{#snippet children(field)}
									<field.TextField
										label="Database name"
										monospace
										autocomplete="off"
									/>
								{/snippet}
							</form.AppField>
						{/if}
						<form.AppField name="databaseUser">
							{#snippet children(field)}
								<field.TextField label="User" monospace autocomplete="off" />
							{/snippet}
						</form.AppField>
					</FieldGrid>
				{/if}
				<form.AppField name="password">
					{#snippet children()}
						<PasswordField label="Password" {engine} />
					{/snippet}
				</form.AppField>
				{#if profile.rootPassword}
					<form.AppField name="rootPassword">
						{#snippet children()}
							<PasswordField label="Root password" {engine} />
						{/snippet}
					</form.AppField>
				{/if}
			</SectionCard>
		</form>
	</form.AppForm>
</NewServicePage>

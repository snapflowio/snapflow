<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { type Database, DatabaseAccount } from '@snapflow/api-client';
import type { ModalResult } from '#lib/components/ui/modal/modal-entry.svelte.ts';

interface ChangePasswordModalProps extends ModalResult<true> {
	database: Database;
	account: DatabaseAccount;
}
</script>

<script lang="ts">
import { MYSQL_ROOT_USER } from '@snapflow/schemas/database/constants/database-engine.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { changeDatabasePasswordMutationOptions } from '#lib/api/databases.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import {
	changePasswordFormSchema,
	generateDatabasePassword,
} from '#lib/features/databases/lib/database-forms.ts';
import { passwordChangeEffect } from '#lib/features/databases/lib/engine-guide.ts';
import PasswordField from '../credentials/password-field.svelte';

let { database, account }: ChangePasswordModalProps = $props();

const modal = useModal<true>();
const change = createMutation(() =>
	changeDatabasePasswordMutationOptions(database.id)
);
const user = $derived(
	account === DatabaseAccount.Root ? MYSQL_ROOT_USER : database.databaseUser
);

const defaultValues = { password: generateDatabasePassword() };

const form = createAppForm(() => ({
	defaultValues,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: changePasswordFormSchema(database.engine) },
	onSubmit: async ({ value }) => {
		const changed = await submitMutation(() =>
			change.mutateAsync({ account, password: value.password })
		);
		if (changed) modal.settle(true);
	},
}));
const pristine = form.useSelector((state) => state.isDefaultValue);
const submitting = form.useSelector((state) => state.isSubmitting);

modal.guard({
	pending: () => submitting.current,
	dirty: () => !pristine.current,
});
</script>

<ModalHeader>Change password</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="text-pretty text-(--text-muted) text-sm">
				{`Choose a new password for the user ${user}, or keep the generated one.`}
			</p>
			<form.AppField name="password">
				{#snippet children()}
					<PasswordField label="New password" engine={database.engine} />
				{/snippet}
			</form.AppField>
			<Notice
				tone="warning"
				announce={false}
				title="Update the services that use it."
				description={passwordChangeEffect(
					database.engine,
					database.dataVolumeId !== null
				)}
			/>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>Change password</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>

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
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

interface DatabaseCredentialsCardProps {
	database: Database;
	service: ServiceDetail;
}

const AUDIT_NOTE =
	'Showing or copying a password, or downloading the certificate authority, is recorded in the audit log.';
</script>

<script lang="ts">
import { MYSQL_ROOT_USER } from '@snapflow/schemas/database/constants/database-engine.constants';
import SectionCard from '#lib/components/detail/section-card.svelte';
import { submitMutation } from '#lib/components/form/submit.ts';
import SettingsCopyRow from '#lib/components/settings/settings-copy-row.svelte';
import SettingsNote from '#lib/components/settings/settings-note.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import Notice from '#lib/components/ui/notice.svelte';
import { engineProfile } from '#lib/features/databases/lib/database-forms.ts';
import { CERTIFICATE_AUTHORITY_FILENAME } from '#lib/features/databases/lib/database-tls.ts';
import { CredentialsSource } from '#lib/features/databases/state/credentials-source.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { downloadFile } from '#lib/utils/download-file.ts';
import Download from '~icons/keyline-icons/download-two-tone';
import CredentialField from '../credentials/credential-field.svelte';
import CredentialsHiddenNotice from '../credentials/credentials-hidden-notice.svelte';
import ChangePasswordModal from './change-password-modal.svelte';

let { database, service }: DatabaseCredentialsCardProps = $props();

const permission = getOrganizationPermission();
const source = new CredentialsSource(() => database.id);
const canChange = $derived(
	service.canWrite && permission.can({ env_vars: ['write'] })
);
const offersCertificateAuthority = $derived(
	database.tlsServed && source.current?.certificateAuthority !== null
);

async function changePassword(account: DatabaseAccount): Promise<void> {
	const changed = await modals.open(ChangePasswordModal, { database, account });
	if (changed) source.reset();
}

async function downloadCertificateAuthority(): Promise<void> {
	const certificateAuthority = await source.read(
		({ certificateAuthority }) => certificateAuthority
	);
	if (certificateAuthority !== null) {
		downloadFile(certificateAuthority, CERTIFICATE_AUTHORITY_FILENAME);
	}
}
</script>

{#snippet changeAction(account: DatabaseAccount)}
	<Chip
		aria-label={`Change password of ${account === DatabaseAccount.Root ? MYSQL_ROOT_USER : database.databaseUser}`}
		variant="ghost"
		size="compact"
		disabled={database.passwordChangePending}
		onclick={() => void changePassword(account)}
	>
		Change password
	</Chip>
{/snippet}
{#snippet changeUser()}
	{@render changeAction(DatabaseAccount.User)}
{/snippet}
{#snippet changeRoot()}
	{@render changeAction(DatabaseAccount.Root)}
{/snippet}

<SectionCard
	title="Credentials"
	description="The user and database name are fixed when the database is created."
	footerNote={service.canReadEnv ? AUDIT_NOTE : undefined}
	body="flush"
>
	<SettingsRows>
		{#if database.passwordChangePending}
			<SettingsNote>
				<Notice
					tone="warning"
					title="A password change is not confirmed yet."
					description="Snapflow checks it again every few minutes while the database runs. Until then, either the old or the new password works."
				/>
			</SettingsNote>
		{/if}
		<SettingsCopyRow
			label="User"
			value={database.databaseUser}
			copyLabel="Copy user"
		/>
		{#if database.databaseName}
			<SettingsCopyRow
				label="Database"
				value={database.databaseName}
				copyLabel="Copy database name"
			/>
		{/if}
		{#if service.canReadEnv}
			<CredentialField
				label="Password"
				{source}
				select={({ password }) => password}
				action={canChange ? changeUser : undefined}
			/>
			{#if engineProfile(database.engine).rootPassword}
				<CredentialField
					label="Root password"
					{source}
					select={({ rootPassword }) => rootPassword}
					action={canChange ? changeRoot : undefined}
				/>
			{/if}
			{#if offersCertificateAuthority}
				<SettingsRow
					label="Certificate authority"
					description="Clients check with this file that the TLS certificate comes from your certificate authority. Turn off the host name check in the client: the certificate is issued for the internal name of the database."
				>
					<Chip
						variant="secondary"
						size="compact"
						leftIcon={Download}
						loading={source.pending}
						onclick={() => void submitMutation(downloadCertificateAuthority)}
					>
						{`Download ${CERTIFICATE_AUTHORITY_FILENAME}`}
					</Chip>
				</SettingsRow>
			{/if}
		{:else}
			<SettingsNote>
				<CredentialsHiddenNotice />
			</SettingsNote>
		{/if}
	</SettingsRows>
</SectionCard>

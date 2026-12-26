<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import SettingsPage from '#lib/components/settings/settings-page.svelte';
import PasskeySettings from '#lib/features/account/components/passkey-settings.svelte';
import SessionSettings from '#lib/features/account/components/session-settings.svelte';
import TwoFactorSettings from '#lib/features/account/components/two-factor/two-factor-settings.svelte';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';

const auth = getAuth();
const impersonating = $derived(Boolean(auth.session?.session.impersonatedBy));
</script>

<SettingsPage
	title="Security"
	description="How you sign in, and the devices signed in to your account."
>
	<PasskeySettings />
	<TwoFactorSettings />
	{#if !impersonating}
		<SessionSettings />
	{/if}
</SettingsPage>

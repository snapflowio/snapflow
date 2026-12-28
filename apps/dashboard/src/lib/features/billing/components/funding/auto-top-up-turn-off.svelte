<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TITLE = 'Turn off auto top-up';
const DESCRIPTION =
	'Stops further top-ups from this wallet. It needs no wallet request, and you can turn it on again under Billing.';
const DONE_TITLE = 'Auto top-up is off';
const MISSING_TITLE = 'This link is incomplete';
const MISSING_DESCRIPTION =
	'Open the link from the email again, or turn auto top-up off under Billing.';
</script>

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { userErrorMessage } from '#lib/api/errors/api-error-details.ts';
import { turnOffAutoTopUpLinkMutationOptions } from '#lib/api/settlement/escrow-writes.ts';
import AuthFormMessage from '#lib/features/auth/components/layout/auth-form-message.svelte';
import AuthStatusCard from '#lib/features/auth/components/layout/auth-status-card.svelte';
import { shortAddress } from '#lib/features/wallet/lib/payment-wallet.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { formatDateTime } from '#lib/utils/format.ts';

interface AutoTopUpTurnOffProps {
	token: string | null;
}

let { token }: AutoTopUpTurnOffProps = $props();

const turnOff = createMutation(() => turnOffAutoTopUpLinkMutationOptions());
const billingHref = resolvePath(Path.BILLING);
</script>

{#snippet turnOffError()}
	{#if turnOff.error}
		<AuthFormMessage type="error">
			{userErrorMessage(turnOff.error)}
		</AuthFormMessage>
	{/if}
{/snippet}

{#if !token}
	<AuthStatusCard
		title={MISSING_TITLE}
		description={MISSING_DESCRIPTION}
		actions={[{ label: 'Open billing', href: billingHref }]}
	/>
{:else if turnOff.data}
	<AuthStatusCard
		title={DONE_TITLE}
		focusTitle
		description={`Top-ups from ${shortAddress(turnOff.data.payerAddress)} stopped on ${formatDateTime(turnOff.data.pausedAt)}.`}
		actions={[{ label: 'Open billing', href: billingHref }]}
	/>
{:else}
	<AuthStatusCard
		title={TITLE}
		description={DESCRIPTION}
		details={turnOffError}
		actions={[
			{
				label: 'Turn off',
				loading: turnOff.isPending,
				disabled: turnOff.isPending,
				onSelect: () => turnOff.mutate(token),
			},
		]}
	/>
{/if}

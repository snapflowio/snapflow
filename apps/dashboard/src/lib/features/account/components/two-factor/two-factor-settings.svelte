<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import type { TwoFactorAction } from './two-factor-confirm-stage.svelte';

const CONFIRM_SIZES: Record<TwoFactorAction, ModalSize> = {
	enable: ModalSize.Md,
	disable: ModalSize.Sm,
	regenerate: ModalSize.Md,
};
</script>

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import DropdownMenu from '#lib/components/ui/dropdown-menu/dropdown-menu.svelte';
import DropdownMenuContent from '#lib/components/ui/dropdown-menu/dropdown-menu-content.svelte';
import DropdownMenuItem from '#lib/components/ui/dropdown-menu/dropdown-menu-item.svelte';
import DropdownMenuSeparator from '#lib/components/ui/dropdown-menu/dropdown-menu-separator.svelte';
import { MENU_LABEL_CLASS } from '#lib/components/ui/dropdown-menu/dropdown-menu-styles.ts';
import DropdownMenuTrigger from '#lib/components/ui/dropdown-menu/dropdown-menu-trigger.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import ChevronDown from '~icons/keyline-icons/chevron-down-two-tone';
import RefreshCw from '~icons/keyline-icons/refresh-cw-two-tone';
import ShieldOff from '~icons/keyline-icons/shield-off-two-tone';
import TwoFactorModal from './two-factor-modal.svelte';

const auth = getAuth();
const enabled = $derived(auth.user?.twoFactorEnabled === true);

function beginAction(action: TwoFactorAction): void {
	void modals.open(TwoFactorModal, { action }, { size: CONFIRM_SIZES[action] });
}
</script>

<SectionCard title="Two-factor">
	<SettingsRow
		label="Authenticator app"
		description="Ask for a one-time code from an authenticator app at sign-in."
	>
		<div class="flex shrink-0 items-center gap-3">
			<Badge size="sm" variant={enabled ? 'success' : 'neutral'}>
				{enabled ? 'Enabled' : 'Disabled'}
			</Badge>
			{#if enabled}
				<DropdownMenu>
					<DropdownMenuTrigger>
						{#snippet child({ props })}
							<Chip
								{...props}
								variant="secondary"
								size="compact"
								rightIcon={ChevronDown}
								aria-label="Manage authenticator app"
							>
								Manage
							</Chip>
						{/snippet}
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end">
						<DropdownMenuItem onSelect={() => beginAction('regenerate')}>
							<RefreshCw />
							<span class={MENU_LABEL_CLASS}>Regenerate recovery codes</span>
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem
							destructive
							onSelect={() => beginAction('disable')}
						>
							<ShieldOff />
							<span class={MENU_LABEL_CLASS}>Turn off</span>
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			{:else}
				<Chip
					variant="secondary"
					size="compact"
					onclick={() => beginAction('enable')}
					aria-label="Set up authenticator app"
				>
					Set up
				</Chip>
			{/if}
		</div>
	</SettingsRow>
</SectionCard>

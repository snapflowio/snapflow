/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BANNED_HARDWARE_REASON_MAX_LENGTH } from '@snapflow/schemas/machine/constants/banned-hardware.constants';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import AdminReasonModal from '#lib/features/admin/components/shared/admin-reason-modal.svelte';

export function openBanHardwareModal(
	machineId: string,
	ban: (reason: string) => Promise<unknown>
): void {
	void modals.open(AdminReasonModal, {
		title: 'Ban hardware',
		description: `Every hardware identifier machine ${machineId} reported is refused at enrollment from now on.`,
		confirmLabel: 'Ban hardware',
		destructive: true,
		maxLength: BANNED_HARDWARE_REASON_MAX_LENGTH,
		onSubmit: ban,
	});
}

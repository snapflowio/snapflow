/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { reauthentication } from '#lib/api/auth/reauthentication.ts';
import { secondFactorStepUp } from '#lib/api/auth/second-factor-step-up.svelte.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import ReauthenticationView from '#lib/features/auth/components/reauthentication-view.svelte';
import SecondFactorView from '#lib/features/auth/components/second-factor-view.svelte';

const STEP_UP_OPTIONS = { size: ModalSize.Sm } as const;

export function presentStepUps(): void {
	reauthentication.present(() =>
		modals.interrupt(ReauthenticationView, {}, STEP_UP_OPTIONS)
	);
	secondFactorStepUp.present((purpose) =>
		modals
			.interrupt(SecondFactorView, { purpose }, STEP_UP_OPTIONS)
			.then((verified) => verified === true)
	);
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type Machine, MachineState } from '@snapflow/api-client';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { copyWithToast } from '#lib/components/ui/clipboard/copy-with-toast.ts';
import ArrowUpRight from '~icons/keyline-icons/arrow-up-right-two-tone';
import Ban from '~icons/keyline-icons/ban-two-tone';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import Pause from '~icons/keyline-icons/pause-two-tone';
import Play from '~icons/keyline-icons/play-two-tone';
import PowerOff from '~icons/keyline-icons/power-off-two-tone';
import {
	MACHINE_DELETE_REQUIRES_PAUSE,
	MACHINE_ID_LABEL,
	machineDeletable,
	machineSchedulingActionLabel,
	machineWithdrawalActionLabel,
	staffPauseNotice,
} from '../machine-format.ts';

export interface MachineActionHandlers {
	onOpen?: (machine: Machine) => void;
	onToggleScheduling?: (machine: Machine) => void;
	onDrainingChange?: (machine: Machine) => void;
	onRevokeIdentity?: (machine: Machine) => void;
	onDelete?: (machine: Machine) => void;
	pending?: boolean;
}

export function machineRowActions(
	machine: Machine,
	handlers: MachineActionHandlers
): ResourceRowAction[] {
	const lifecycle = machine.state !== MachineState.Decommissioned;
	const {
		onOpen,
		onToggleScheduling,
		onDrainingChange,
		onRevokeIdentity,
		onDelete,
		pending = false,
	} = handlers;
	const deletable = machineDeletable(machine);
	return [
		{
			icon: ArrowUpRight,
			label: 'Open',
			onSelect: () => onOpen?.(machine),
			visible: Boolean(onOpen),
		},
		{
			icon: machine.unschedulable ? Play : Pause,
			label: machineSchedulingActionLabel(machine),
			onSelect: () => onToggleScheduling?.(machine),
			disabled: pending || Boolean(machine.staffPauseReason),
			disabledReason: staffPauseNotice(machine),
			visible: lifecycle && Boolean(onToggleScheduling),
		},
		{
			icon: PowerOff,
			label: machineWithdrawalActionLabel(machine),
			onSelect: () => onDrainingChange?.(machine),
			destructive: !machine.draining,
			disabled: pending,
			visible: lifecycle && Boolean(onDrainingChange),
		},
		{
			icon: Ban,
			label: 'Revoke identity',
			onSelect: () => onRevokeIdentity?.(machine),
			disabled: pending,
			visible:
				lifecycle &&
				machine.state !== MachineState.Revoked &&
				Boolean(onRevokeIdentity),
		},
		{
			icon: Copy,
			label: 'Copy ID',
			onSelect: () => void copyWithToast(machine.id, MACHINE_ID_LABEL),
		},
		{
			icon: Bin2,
			label: 'Delete',
			destructive: true,
			onSelect: () => onDelete?.(machine),
			disabled: pending || !deletable,
			disabledReason: deletable ? undefined : MACHINE_DELETE_REQUIRES_PAUSE,
			separated: true,
			visible: Boolean(onDelete),
		},
	];
}

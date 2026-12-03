/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ReactNode } from 'react';
import {
	UI_BADGE,
	UI_BADGE_DOT,
	UI_KEY_VALUE_ROW,
	UI_LABEL,
	UI_METER,
	UI_METER_FILL,
	UI_MONO,
	UI_PANEL,
	UI_PANEL_HEADER,
	UI_PANEL_TITLE,
	UI_SWITCH,
	UI_SWITCH_THUMB,
} from '@/components/landing/vignette/ui-styles';
import {
	ENROLLMENT,
	HOST_MACHINE,
	limitLabel,
	MACHINE_CONTROL,
	MACHINE_LIMITS,
	ResourceState,
	STATE_TONE,
	shareOf,
} from '@/components/landing/vignette/vignette-data';
import type { NightShiftStep } from '@/components/landing/visuals/night-shift/night-shift-config';

const CODE_LABEL = 'Enrollment code';
const CHECK_PASSED = 'Passed';
const GPU_LABEL = 'GPU';
const CURRENT_WORK_LABEL = 'Current work';
const CPU_IN_USE_LABEL = 'CPU in use';
const PERCENT_SIGN = '%';

const PANEL_STATE = {
	connect: ENROLLMENT.state,
	limits: ResourceState.Listed,
	control: MACHINE_CONTROL.state,
} as const satisfies Record<NightShiftStep, keyof typeof STATE_TONE>;

function Badge({
	state,
	dot = false,
}: {
	state: keyof typeof STATE_TONE;
	dot?: boolean;
}) {
	return (
		<span className={UI_BADGE[STATE_TONE[state]]}>
			{dot && <span className={UI_BADGE_DOT} aria-hidden="true" />}
			{state}
		</span>
	);
}

function Row({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className={UI_KEY_VALUE_ROW}>
			<span className={UI_LABEL}>{label}</span>
			<span className="flex min-w-0 items-center gap-2 text-(--text-primary)">
				{children}
			</span>
		</div>
	);
}

function Meter({ share }: { share: string }) {
	return (
		<span className={`${UI_METER} w-20`}>
			<span className={UI_METER_FILL} style={{ width: share }} />
		</span>
	);
}

function ConnectRows() {
	return (
		<>
			<Row label={CODE_LABEL}>
				<span className={UI_MONO}>{ENROLLMENT.code}</span>
			</Row>
			{ENROLLMENT.checks.map((check) => (
				<Row key={check} label={check}>
					{CHECK_PASSED}
				</Row>
			))}
		</>
	);
}

function LimitsRows() {
	return (
		<>
			{MACHINE_LIMITS.map(({ label, used, total, unit }) => (
				<Row key={label} label={label}>
					<span className="truncate tabular-nums">
						{limitLabel(used, total, unit)}
					</span>
					<Meter share={shareOf(used, total)} />
				</Row>
			))}
			<Row label={GPU_LABEL}>
				{HOST_MACHINE.gpu.model}
				<span className={UI_SWITCH}>
					<span className={UI_SWITCH_THUMB} />
				</span>
			</Row>
		</>
	);
}

function ControlRows() {
	return (
		<>
			<Row label={MACHINE_CONTROL.available}>
				<span className={UI_SWITCH}>
					<span className={UI_SWITCH_THUMB} />
				</span>
			</Row>
			<Row label={CURRENT_WORK_LABEL}>{MACHINE_CONTROL.currentWork}</Row>
			<Row label={CPU_IN_USE_LABEL}>
				<span className="tabular-nums">
					{MACHINE_CONTROL.cpuInUse}
					{PERCENT_SIGN}
				</span>
				<Meter share={`${MACHINE_CONTROL.cpuInUse}${PERCENT_SIGN}`} />
			</Row>
		</>
	);
}

const STEP_ROWS = {
	connect: ConnectRows,
	limits: LimitsRows,
	control: ControlRows,
} as const satisfies Record<NightShiftStep, () => ReactNode>;

export function OwnerStepPanel({
	step,
	className = '',
}: {
	step: NightShiftStep;
	className?: string;
}) {
	const Rows = STEP_ROWS[step];
	return (
		<div aria-hidden="true" className={`${UI_PANEL} ${className}`}>
			<div className={UI_PANEL_HEADER}>
				<span className={UI_PANEL_TITLE}>{HOST_MACHINE.name}</span>
				<Badge state={PANEL_STATE[step]} dot />
			</div>
			<div className="divide-y divide-border">
				<Rows />
			</div>
		</div>
	);
}

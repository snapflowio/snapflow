/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const MACHINE_DEVELOPMENT_APP_VERSION = 'v0.0.0-dev' as const;
export const MACHINE_HEALTH_STALE_THRESHOLD_MS = 60_000;
export const MACHINE_SSH_HOST_PUBLIC_KEY_MAX_LENGTH = 1_024;
export const MACHINE_READINESS_REASON_MAX_LENGTH = 1_024;
export const MACHINE_SERVICE_HEALTH_MAX_ITEMS = 32;
export const MACHINE_IDENTITY_REVOKED_REASON = 'Machine identity revoked';

export const MACHINE_REMOVED_MESSAGE = 'The machine was removed';

export const MACHINE_DECOMMISSIONED_JOB_FAILURE =
	'The machine was decommissioned';

export const MACHINE_REVOKED_REASON =
	'Snapflow revoked this machine for good and retired its identity';

export const MACHINE_REVOCATION_WITHDRAWN_REASON =
	'Snapflow withdrew the revocation of this machine. Start Snapflow on the machine to connect it again.';

export const MACHINE_REVOKED_JOB_FAILURE = 'The machine was revoked';

export const MACHINE_REVOCATION_FINAL_MESSAGE =
	'Snapflow ordered this machine to erase its workloads, volumes and keys. It cannot be resumed while that order stands.';

export const MACHINE_DECOMMISSIONED_MESSAGE =
	'This machine is already decommissioned. Enroll it again to bring it back.';

export const MACHINE_REVOCATION_WITHDRAWN_MESSAGE =
	'Snapflow withdrew the revocation of this machine or its erase order. Erase nothing more, keep its workloads, volumes and keys and go on serving.';

export const MACHINE_REVOCATION_EVACUATING_MESSAGE =
	'Snapflow is still moving workloads and saving volumes off this machine, or no sanctions case is confirmed yet. Keep serving and ask again; nothing may be erased yet.';

export const MACHINE_EVACUATION_ACTIVE_MESSAGE =
	'Snapflow is moving workloads off this machine because it is required by law to stop service here. The machine cannot be resumed while that revocation stands.';

export const MACHINE_ERASE_ORDERED_MESSAGE =
	'Snapflow ordered this machine to erase its disks. Until it reports the erase it may only read and confirm that order.';

export const MACHINE_ERASE_PENDING_MESSAGE =
	'Snapflow ordered this machine to erase its disks and the machine has not reported it yet. Start Snapflow on the machine so it can erase and confirm.';

export const MACHINE_HELD_DELETE_MESSAGE =
	'Snapflow holds this machine for a legal check. It cannot be deleted until the check ends.';

export const MACHINE_REVOKED_DELETE_MESSAGE =
	'Snapflow revoked this machine and keeps it as a record of that. It cannot be deleted.';

export const MACHINE_REVOCATION_RESTORE = {
	JOB_NAME: 'restore-cancelled-machine-revocations',
	LOCK_TTL_SECONDS: 120,
	BATCH_SIZE: 20,
	MAX_ATTEMPTS: 30,
} as const;

export const MACHINE_HEALTH_CHECK = {
	JOB_NAME: 'check-machines',
	LOCK_TTL_SECONDS: 60,
} as const;

export const MACHINE_DECOMMISSION_CHECK = {
	JOB_NAME: 'check-decommission-machines',
	LOCK_TTL_SECONDS: 60,
} as const;

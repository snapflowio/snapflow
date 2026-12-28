/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BadRequestException,
	ConflictException,
	NotFoundException,
	PayloadTooLargeException,
	ServiceUnavailableException,
} from '@nestjs/common';
import { BYTES_PER_KIB } from '@snapflow/schemas/common/constants/byte.constants';
import type { GpuType } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import { SERVICE_BASIC_AUTH_LIMITS } from '@snapflow/schemas/service/constants/service-basic-auth.constants';
import { SERVICE_MOUNT_LIMITS } from '@snapflow/schemas/service/constants/service-mount.constants';
import { SERVICE_PATCH_LIMITS } from '@snapflow/schemas/service/constants/service-patch.constants';
import { SERVICE_PORT_LIMITS } from '@snapflow/schemas/service/constants/service-port.constants';
import { SERVICE_REDIRECT_LIMITS } from '@snapflow/schemas/service/constants/service-redirect.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { ServiceErrorCode } from '../enums/service-error-code.enum';

export const SERVICE_ERRORS = {
	envReferenceInvalid: (message: string) =>
		new BadRequestException(
			apiError(ServiceErrorCode.ENV_REFERENCE_INVALID, message)
		),
	notDeployed: () =>
		new ConflictException(
			apiError(
				ServiceErrorCode.NOT_DEPLOYED,
				'The service has nothing to start. Deploy it first.'
			)
		),
	volumeNotFound: (name: string) =>
		new NotFoundException(
			apiError(
				ServiceErrorCode.VOLUME_NOT_FOUND,
				`The service has no volume named ${name}. Add a volume mount first, or choose another volume.`
			)
		),
	reloadUnavailable: () =>
		new BadRequestException(
			apiError(
				ServiceErrorCode.RELOAD_UNAVAILABLE,
				'A Compose project cannot be reloaded. Deploy it to apply the changes.'
			)
		),
	commitUnavailable: () =>
		new BadRequestException(
			apiError(
				ServiceErrorCode.COMMIT_UNAVAILABLE,
				'A commit can only be chosen when a service with a git source is deployed, not when it is rebuilt.'
			)
		),
	freshVolumesUnavailable: () =>
		new BadRequestException(
			apiError(
				ServiceErrorCode.FRESH_VOLUMES_UNAVAILABLE,
				'Only a Compose project can be deployed with fresh volumes.'
			)
		),
	reloadFailed: (cause: unknown) =>
		new BadRequestException(
			apiError(ServiceErrorCode.RELOAD_FAILED, 'Error reloading application'),
			{ cause }
		),
	configurationRejected: (reason: string) =>
		new BadRequestException(
			apiError(
				ServiceErrorCode.CONFIGURATION_REJECTED,
				`A machine cannot run this configuration, so the running version was left as it is: ${reason}`
			)
		),
	readinessTimeout: (seconds: number) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.READINESS_TIMEOUT,
				`The new version did not become ready within ${seconds} seconds.`
			)
		),
	previousNotStopped: (seconds: number) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.PREVIOUS_NOT_STOPPED,
				`The previous version did not stop and release its data volume within ${seconds} seconds.`
			)
		),
	previousNotRestored: (failure: string, reason: string) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.PREVIOUS_NOT_RESTORED,
				`The new version failed: ${failure} The previous version could not be brought back: ${reason} Deploy the service again.`
			)
		),
	dataVolumeInUse: () =>
		new ConflictException(
			apiError(
				ServiceErrorCode.DATA_VOLUME_IN_USE,
				'The volume is busy or in use by a service or a sandbox. Detach it or wait for its current operation to finish, then try again.'
			)
		),
	dataNotSaved: (reason: string) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.DATA_NOT_SAVED,
				`The data could not be backed up, so the new version did not start: ${reason}`
			)
		),
	dataNotBackedUp: () =>
		new ConflictException(
			apiError(
				ServiceErrorCode.DATA_NOT_SAVED,
				'The machine that holds the data of this service is offline and the data has no completed backup, so the service cannot move. It starts again when the machine is back.'
			)
		),
	dataBackupOutdated: (completedAt: Date) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.DATA_NOT_SAVED,
				`The machine that holds the data of this service is offline and the newest backup is from ${completedAt.toISOString()}, well before the machine went offline. The service does not move by itself. It starts again when the machine is back. To start it from that backup now, deploy it yourself. The newer data then stays on the disk of the old machine.`
			)
		),
	dataNotGrown: (sizeGiB: number, reason: string) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.DATA_NOT_GROWN,
				`The data volume could not grow to ${sizeGiB} GiB and keeps its size: ${reason}`
			)
		),
	imageNotDownloaded: (image: string, reason: string) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.IMAGE_NOT_DOWNLOADED,
				`The machine could not download ${image}: ${reason}`
			)
		),
	deploymentRunning: () =>
		new ConflictException(
			apiError(
				ServiceErrorCode.DEPLOYMENT_RUNNING,
				'A deployment of the service is running. Cancel it or wait for it to finish, then try again.'
			)
		),
	rolloutInProgress: () =>
		new ConflictException(
			apiError(
				ServiceErrorCode.ROLLOUT_IN_PROGRESS,
				'Another version of the service is being rolled out. Wait for it to finish, then try again.'
			)
		),
	restoreInProgress: () =>
		new ConflictException(
			apiError(
				ServiceErrorCode.RESTORE_IN_PROGRESS,
				'A restore is running on this service. Wait for it to finish or cancel it, then try again.'
			)
		),
	rolloutInterrupted: (cause: unknown) =>
		new ServiceUnavailableException(
			apiError(
				ServiceErrorCode.ROLLOUT_INTERRUPTED,
				'The server restarted before the new version was ready. It continues in the background. Check the status of the service in a minute.'
			),
			{ cause }
		),
	rolloutFailed: (failure: string | null) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.ROLLOUT_FAILED,
				failure ??
					'The rollout was interrupted before the new version was ready.'
			)
		),
	preDeployCommandFailed: (failure: string) =>
		new ConflictException(
			apiError(ServiceErrorCode.PRE_DEPLOY_COMMAND_FAILED, failure)
		),
	stateChangeTimeout: (seconds: number) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.STATE_CHANGE_TIMEOUT,
				`The service is still changing state after ${seconds} seconds. Wait for it to finish, then try again.`
			)
		),
	workloadFailed: (reason: string) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.WORKLOAD_FAILED,
				`The new version failed to start: ${reason}`
			)
		),
	workloadEnded: (reason: string) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.WORKLOAD_FAILED,
				`The new version stopped before it was ready: ${reason}`
			)
		),
	replicasErrored: (errored: number, replicas: number) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.WORKLOAD_FAILED,
				`${errored} of ${replicas} replicas are in an error state and cannot start again. Deploy or reload the service to replace them.`
			)
		),
	containerEnded: (name: string, condition: string) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.WORKLOAD_FAILED,
				`Container ${name} stopped before the new version was ready (${condition}).`
			)
		),
	containerUnhealthy: (name: string, failure: string) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.WORKLOAD_FAILED,
				`The health check of container ${name} failed before the new version was ready: ${failure}`
			)
		),
	mountNotFound: () =>
		new NotFoundException(
			apiError(ServiceErrorCode.MOUNT_NOT_FOUND, 'Mount not found')
		),
	mountInvalid: (message: string) =>
		new BadRequestException(apiError(ServiceErrorCode.MOUNT_INVALID, message)),
	mountContentChanged: () =>
		new ConflictException(
			apiError(
				ServiceErrorCode.MOUNT_CONTENT_CHANGED,
				'The file changed on disk after you opened it. Reopen the editor to load the latest version.'
			)
		),
	mountPathTaken: (mountPath: string) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.MOUNT_PATH_TAKEN,
				`The service already has a mount at ${mountPath}. Edit that mount, or choose another path.`
			)
		),
	tooManyMounts: () =>
		new BadRequestException(
			apiError(
				ServiceErrorCode.TOO_MANY_MOUNTS,
				`A service can have at most ${SERVICE_MOUNT_LIMITS.MAXIMUM_MOUNTS_PER_SERVICE} mounts. Remove a mount you no longer use, then try again.`
			)
		),
	notRunning: () =>
		new ConflictException(
			apiError(
				ServiceErrorCode.NOT_RUNNING,
				'The service has no running replica. Start or deploy it, then try again.'
			)
		),
	replicaNotRunning: () =>
		new ConflictException(
			apiError(
				ServiceErrorCode.REPLICA_NOT_RUNNING,
				'This replica is no longer running. Pick a running replica, then try again.'
			)
		),
	containerNotFound: (name: string) =>
		new NotFoundException(
			apiError(
				ServiceErrorCode.CONTAINER_NOT_FOUND,
				`The service has no running container named ${name}. Pick a container from the containers list.`
			)
		),
	containerNotRestarted: (name: string, reason: string) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.CONTAINER_NOT_RESTARTED,
				`Container ${name} could not be restarted: ${reason}`
			)
		),
	fileMountsTooLarge: () =>
		new PayloadTooLargeException(
			apiError(
				ServiceErrorCode.FILE_MOUNTS_TOO_LARGE,
				`The file mounts of a service can hold at most ${SERVICE_MOUNT_LIMITS.MAXIMUM_FILE_MOUNTS_BYTES} bytes together. Shrink or remove a file mount, then try again.`
			)
		),
	patchNotFound: () =>
		new NotFoundException(
			apiError(ServiceErrorCode.PATCH_NOT_FOUND, 'Patch not found')
		),
	patchPathTaken: (filePath: string) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.PATCH_PATH_TAKEN,
				`The service already has a patch for ${filePath}. Edit that patch instead.`
			)
		),
	patchContentChanged: () =>
		new ConflictException(
			apiError(
				ServiceErrorCode.PATCH_CONTENT_CHANGED,
				'The patch changed after you opened it. Reopen the editor to load the latest version.'
			)
		),
	tooManyPatches: () =>
		new BadRequestException(
			apiError(
				ServiceErrorCode.TOO_MANY_PATCHES,
				`A service can have at most ${SERVICE_PATCH_LIMITS.MAXIMUM_PATCHES_PER_SERVICE} patches. Remove a patch you no longer use, then try again.`
			)
		),
	patchesTooLarge: () =>
		new PayloadTooLargeException(
			apiError(
				ServiceErrorCode.PATCHES_TOO_LARGE,
				`The patches of a service can hold at most ${SERVICE_PATCH_LIMITS.MAXIMUM_PATCHES_BYTES / BYTES_PER_KIB} KiB together. Shrink or remove a patch, then try again.`
			)
		),
	patchesUnsupported: () =>
		new BadRequestException(
			apiError(
				ServiceErrorCode.PATCHES_UNSUPPORTED,
				'A database has no source code to patch.'
			)
		),
	portNotFound: () =>
		new NotFoundException(
			apiError(ServiceErrorCode.PORT_NOT_FOUND, 'Port not found')
		),
	tooManyPorts: () =>
		new BadRequestException(
			apiError(
				ServiceErrorCode.TOO_MANY_PORTS,
				`A service can have at most ${SERVICE_PORT_LIMITS.MAXIMUM_PORTS_PER_SERVICE} ports. Remove a port you no longer use, then try again.`
			)
		),
	redirectNotFound: () =>
		new NotFoundException(
			apiError(ServiceErrorCode.REDIRECT_NOT_FOUND, 'Redirect not found')
		),
	tooManyRedirects: () =>
		new BadRequestException(
			apiError(
				ServiceErrorCode.TOO_MANY_REDIRECTS,
				`A service can have at most ${SERVICE_REDIRECT_LIMITS.MAXIMUM_REDIRECTS_PER_SERVICE} redirects. Remove a redirect you no longer use, then try again.`
			)
		),
	redirectsTooComplex: () =>
		new BadRequestException(
			apiError(
				ServiceErrorCode.REDIRECTS_TOO_COMPLEX,
				'The redirects of this service are too complex together. Use fewer redirects or regular expressions with fewer repetitions.'
			)
		),
	basicAuthNotFound: () =>
		new NotFoundException(
			apiError(ServiceErrorCode.BASIC_AUTH_NOT_FOUND, 'Security not found')
		),
	tooManyBasicAuthUsers: () =>
		new BadRequestException(
			apiError(
				ServiceErrorCode.TOO_MANY_BASIC_AUTH_USERS,
				`A service can have at most ${SERVICE_BASIC_AUTH_LIMITS.MAXIMUM_USERS_PER_SERVICE} basic auth users. Remove a user you no longer need, then try again.`
			)
		),
	basicAuthUsernameTaken: () =>
		new ConflictException(
			apiError(
				ServiceErrorCode.BASIC_AUTH_USERNAME_TAKEN,
				'Username already exists for this application. Please choose a different username.'
			)
		),
	tagsNotFound: () =>
		new NotFoundException(
			apiError(
				ServiceErrorCode.TAGS_NOT_FOUND,
				'One or more tags not found in your organization'
			)
		),
	gpuUnavailable: (
		gpu: number,
		gpuType: GpuType | null,
		interruptible: boolean
	) =>
		new ConflictException(
			apiError(
				ServiceErrorCode.GPU_UNAVAILABLE,
				`No machine the service may deploy to has ${gpu} ${gpuType ?? 'GPU'} for ${interruptible ? 'interruptible' : 'on-demand'} work. Change the deploy target, the GPU model or its minimum memory${interruptible ? '' : ', or run the service interruptible'}.`
			)
		),
} as const;

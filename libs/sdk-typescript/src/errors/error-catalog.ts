/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ApiErrorCode } from '@snapflow/api-client';
import { SUPPORT_EMAIL } from '@snapflow/schemas/common/constants/support.constants';

export const SdkErrorCode = {
	CONFIGURATION_MISSING: 'sdk_configuration_missing',
	CONFIGURATION_INVALID: 'sdk_configuration_invalid',
	CONNECTION_FAILED: 'sdk_connection_failed',
	REQUEST_TIMEOUT: 'sdk_request_timeout',
	COMMAND_TIMEOUT: 'sdk_command_timeout',
	COMMAND_EXIT_UNKNOWN: 'sdk_command_exit_unknown',
	SANDBOX_STATE_TIMEOUT: 'sdk_sandbox_state_timeout',
	SNAPSHOT_TIMEOUT: 'sdk_snapshot_timeout',
	WEBHOOK_SIGNATURE_INVALID: 'sdk_webhook_signature_invalid',
	WEBHOOK_TIMESTAMP_OUT_OF_RANGE: 'sdk_webhook_timestamp_out_of_range',
	SANDBOX_FAILED: 'sdk_sandbox_failed',
	SNAPSHOT_FAILED: 'sdk_snapshot_failed',
	RESOURCES_INVALID: 'sdk_resources_invalid',
	DEPLOYMENT_FAILED: 'sdk_deployment_failed',
	DEPLOYMENT_TIMEOUT: 'sdk_deployment_timeout',
	SOURCE_UPLOAD_FAILED: 'sdk_source_upload_failed',
} as const;

export type SdkErrorCode = (typeof SdkErrorCode)[keyof typeof SdkErrorCode];

export type SnapflowErrorCode = ApiErrorCode | SdkErrorCode;

export const HttpStatus = {
	BAD_REQUEST: 400,
	UNAUTHORIZED: 401,
	PAYMENT_REQUIRED: 402,
	FORBIDDEN: 403,
	NOT_FOUND: 404,
	REQUEST_TIMEOUT: 408,
	CONFLICT: 409,
	UNPROCESSABLE_ENTITY: 422,
	TOO_EARLY: 425,
	TOO_MANY_REQUESTS: 429,
	INTERNAL_SERVER_ERROR: 500,
	BAD_GATEWAY: 502,
	SERVICE_UNAVAILABLE: 503,
	GATEWAY_TIMEOUT: 504,
} as const;

const RETRY_LATER_NEXT_STEP = `Retry after a short delay. If it keeps failing, contact ${SUPPORT_EMAIL} with the request time.`;
const UNAUTHORIZED_NEXT_STEP =
	'Check that the API key is valid and not revoked, then set SNAPFLOW_API_KEY or pass { apiKey }.';
const ADD_FUNDS_NEXT_STEP =
	'Add funds to the escrow on the Billing page of the dashboard, then retry.';
const RATE_LIMITED_NEXT_STEP = 'Back off and retry after a short delay.';
const CONTACT_SUPPORT_NEXT_STEP = `Contact ${SUPPORT_EMAIL}.`;
const ABUSE_REVIEW_NEXT_STEP = `Open the abuse notice in the dashboard to see the case or appeal the decision, or contact ${SUPPORT_EMAIL}.`;
const ALL_PROJECTS_NEXT_STEP =
	'Use an API key for all projects, or ask an owner or admin of the organization.';
const MACHINE_CAPACITY_NEXT_STEP =
	'Stop something on that machine or relocate the environment with environment.relocate(), then retry.';
const SANCTIONED_REGION_NEXT_STEP = `Snapflow cannot be used from there. Contact ${SUPPORT_EMAIL} if your location was detected wrongly.`;
const SESSION_ONLY_ERROR_CODE = 'AUTH_METHOD_NOT_ALLOWED';
const SESSION_ONLY_NEXT_STEP =
	'API keys cannot make this change. Sign in to the Snapflow dashboard and change it there: automatic top-up and budgets on the Billing page.';

const NEXT_STEPS: Readonly<Partial<Record<SnapflowErrorCode, string>>> = {
	[SdkErrorCode.CONFIGURATION_MISSING]:
		'Set the SNAPFLOW_API_KEY environment variable or pass { apiKey } to new Snapflow(). Create a key in the dashboard under Settings > API keys.',
	[SdkErrorCode.CONFIGURATION_INVALID]:
		'Set SNAPFLOW_API_URL or { apiUrl } to an absolute URL such as https://snapflow.io/api, or leave it unset to use the default.',
	[SdkErrorCode.CONNECTION_FAILED]:
		'Check the network connection and SNAPFLOW_API_URL, then retry.',
	[SdkErrorCode.REQUEST_TIMEOUT]: 'Retry, or pass a larger timeout.',
	[SdkErrorCode.COMMAND_TIMEOUT]:
		'Pass a larger timeout, or run the command in the background with sandbox.process.spawn(). The output up to the timeout is in error.cause.',
	[SdkErrorCode.SANDBOX_STATE_TIMEOUT]:
		'Pass a larger timeout, or call sandbox.get() later and check its state, errorReason and termination.',
	[SdkErrorCode.DEPLOYMENT_FAILED]:
		'Read the deployment logs with deployment.logs(), fix the cause and deploy again.',
	[SdkErrorCode.DEPLOYMENT_TIMEOUT]:
		'Pass a larger timeout, or call deployment.get() later and check its status.',
	[SdkErrorCode.SOURCE_UPLOAD_FAILED]: RETRY_LATER_NEXT_STEP,
	[SdkErrorCode.RESOURCES_INVALID]:
		"Fix the resources field named in the message, or omit it to use the snapshot's value.",
	[SdkErrorCode.SANDBOX_FAILED]:
		'Read errorReason from sandbox.get(). Call sandbox.recover() when recoverable is true, otherwise delete the sandbox and create a new one.',
	[SdkErrorCode.SNAPSHOT_TIMEOUT]:
		'Pass a larger timeout, or call snapflow.snapshot(name).get() later and check its state.',
	[SdkErrorCode.COMMAND_EXIT_UNKNOWN]:
		'The command finished but its exit code was not reported. Run it again, or read its output with command.logs().',
	[SdkErrorCode.WEBHOOK_SIGNATURE_INVALID]:
		'Pass the raw request body, the webhook headers and the signing secret of this endpoint. Rotate the secret with snapflow.webhook(id).rotateSecret() if it may have leaked.',
	[SdkErrorCode.WEBHOOK_TIMESTAMP_OUT_OF_RANGE]:
		'Check the server clock. The delivery is older or newer than the tolerance, so it may be a replay.',
	[SdkErrorCode.SNAPSHOT_FAILED]: `The sandbox is unchanged and stopped. Delete the failed snapshot, then try the capture again; if it keeps failing, contact ${SUPPORT_EMAIL}.`,
	[ApiErrorCode.Unauthorized]: UNAUTHORIZED_NEXT_STEP,
	[ApiErrorCode.ValidationFailed]:
		'Fix the parameters listed in the message and retry.',
	[ApiErrorCode.InsufficientCredit]: ADD_FUNDS_NEXT_STEP,
	[ApiErrorCode.PaymentRequired]: ADD_FUNDS_NEXT_STEP,
	[ApiErrorCode.AutomaticPaymentsRequired]:
		"Snapflow signs the vouchers that pay for usage with the organization's delegated signer. Turn on automatic payments (or renew or raise them, as the reason says) on the Billing page of the dashboard.",
	[ApiErrorCode.MonthlyBudgetExhausted]:
		'Raise the monthly spend limit on the Billing page of the dashboard, or wait for the next billing period.',
	[ApiErrorCode.ApiKeyBudgetExhausted]:
		'Raise the compute budget of this API key in the dashboard, or use another key.',
	[ApiErrorCode.ApiKeyBudgetWouldBeExceeded]:
		'Raise the compute spending limit of this API key in the dashboard, stop some of the running services or sandboxes it started, or use another key.',
	[ApiErrorCode.ApiKeyConcurrencyExhausted]:
		'Stop a service or sandbox started with this API key, or raise its budget in the dashboard.',
	[ApiErrorCode.WorkloadQuotaExceeded]: `Stop or delete services and sandboxes you no longer need, or contact ${SUPPORT_EMAIL} to raise the organization limits. Settings > Limits in the dashboard shows current usage.`,
	[ApiErrorCode.WorkloadResourceLimitExceeded]: `Request fewer resources, or contact ${SUPPORT_EMAIL} to raise the limit for one service or sandbox.`,
	[ApiErrorCode.PersistentWorkloadNotAllowed]:
		'Create the sandbox with mode: WorkloadMode.Ephemeral.',
	[ApiErrorCode.NoAvailableMachine]:
		'Widen placement.locations or the GPU types, remove placement.machineId, or retry later. Services use the placement of their environment; change it with environment.update().',
	[ApiErrorCode.MachineUnavailable]:
		'Retry with one of error.alternatives as placement.machineId, or omit placement.machineId to let Snapflow choose.',
	[ApiErrorCode.PriceChanged]:
		'Review error.quote, then retry with its price card as placement.expectedPriceCardId.',
	[ApiErrorCode.PriceAboveMaximum]:
		'Raise placement.maxHourlyPriceMicroUsd, or choose a cheaper listing.',
	[ApiErrorCode.WorkloadStateChangeInProgress]:
		'Wait for the current change to finish, then retry. For a sandbox, use sandbox.waitUntilStarted() or sandbox.waitUntilStopped().',
	[ApiErrorCode.OperationInProgress]:
		'Wait for the running operation to finish, then retry.',
	[ApiErrorCode.ResourceModified]: 'Fetch the resource again, then retry.',
	[ApiErrorCode.SandboxNotFound]:
		'Check the sandbox ID or name; the sandbox may have been deleted.',
	[ApiErrorCode.WorkloadStateInvalid]:
		'Read the current state of the service or sandbox, and retry once it allows the operation.',
	[ApiErrorCode.WorkloadErrored]:
		'Deploy a service again. For a sandbox, call sandbox.recover() when sandbox.get() reports recoverable, otherwise delete it and create a new one.',
	[ApiErrorCode.SandboxNameTaken]: 'Use another sandbox name.',
	[ApiErrorCode.SnapshotNotFound]:
		'Check the snapshot ID or name; create the snapshot first if it does not exist.',
	[ApiErrorCode.SnapshotNotReady]:
		'Wait until the snapshot is active, then retry.',
	[ApiErrorCode.SnapshotDiskTooSmall]:
		'Request at least the disk size named in the message, or use a smaller snapshot.',
	[ApiErrorCode.VolumeNotFound]:
		'Check the volume ID or name; the volume may have been deleted.',
	[ApiErrorCode.GpuTypeNotAllowed]: `Request one of the GPU types listed in the message, or contact ${SUPPORT_EMAIL} to enable more.`,
	[ApiErrorCode.CursorInvalid]:
		'List again from the first page without a cursor.',
	[ApiErrorCode.ResourceVersionRequired]:
		'Fetch the resource and send its version in the If-Match header.',
	[ApiErrorCode.ResourceVersionInvalid]:
		'Fetch the resource and send its current version in the If-Match header.',
	[ApiErrorCode.TermsAcceptanceRequired]:
		'Sign in to the Snapflow dashboard as the user who created this API key and accept the current Terms of Service, then retry.',
	[ApiErrorCode.MaintenanceMode]:
		'Snapflow is under maintenance. Retry after a few minutes.',
	[ApiErrorCode.IdempotencyKeyReused]:
		'Use a new idempotencyKey for a request with different parameters.',
	[ApiErrorCode.IdempotencyRequestInProgress]:
		'Wait for the first request with this idempotencyKey to finish, then retry.',
	[ApiErrorCode.TeamWalletRequired]:
		'Create the team wallet under Billing > Team wallet in the dashboard before running paid services or sandboxes.',
	[ApiErrorCode.ApiKeyLimitedToProjects]:
		'Pass the environmentId of a project this API key may use, or use an API key for all projects. To add a project, create it in the dashboard and add it to the key.',
	[ApiErrorCode.AllProjectsAccessRequired]: ALL_PROJECTS_NEXT_STEP,
	[ApiErrorCode.EnvironmentServicesOutOfReach]: ALL_PROJECTS_NEXT_STEP,
	[ApiErrorCode.TagUsedOutOfReach]: ALL_PROJECTS_NEXT_STEP,
	[ApiErrorCode.SandboxEnvironmentRequired]:
		'Pass environmentId, or remove the references to environment and project variables from envVars.',
	[ApiErrorCode.EnvironmentHasSandboxes]:
		'List them with snapflow.sandboxes.list({ environmentId }), then delete each with sandbox.delete() or move it with sandbox.setEnvironment().',
	[ApiErrorCode.ProjectHasSandboxes]:
		'List them with snapflow.sandboxes.list({ projectId }), then delete each with sandbox.delete() or move it with sandbox.setEnvironment().',
	[ApiErrorCode.EnvironmentMachineFull]: `${MACHINE_CAPACITY_NEXT_STEP} A sandbox can also run on another machine without joinEnvironmentNetwork.`,
	[ApiErrorCode.EnvironmentMachineUnavailable]:
		'Retry when the machine is back, or relocate the environment with environment.relocate(). A sandbox can also run on another machine without joinEnvironmentNetwork.',
	[ApiErrorCode.BuildNoCapacity]: MACHINE_CAPACITY_NEXT_STEP,
	[ApiErrorCode.ComposeNoCapacity]: MACHINE_CAPACITY_NEXT_STEP,
	[ApiErrorCode.ComposePreparationTimedOut]: RETRY_LATER_NEXT_STEP,
	[ApiErrorCode.GitSourceFetchTimedOut]: RETRY_LATER_NEXT_STEP,
	[ApiErrorCode.ServiceRolloutInterrupted]:
		'The change continues in the background. Check the status with service.get() in a minute before you retry.',
	[ApiErrorCode.ServiceEnvChanged]:
		'Read the variables again with service.variables.list() and redo the change. Pass the current text as expectedEnv when you save it directly.',
	[ApiErrorCode.ApplicationDockerfileChanged]:
		'Fetch the application again with service.application.get() and redo the change on its current Dockerfile. Pass that as expectedDockerfileContent when you save.',
	[ApiErrorCode.ComposeFileChanged]:
		'Fetch the service again with service.compose.get() and redo the change on its current Compose file. Pass that as expectedComposeFile when you save.',
	[ApiErrorCode.ServiceMountContentChanged]:
		'Fetch the mounts again with service.storage.mounts.list() and redo the change on the current content. Pass that as expectedContent when you save.',
	[ApiErrorCode.WorkloadAbuseHold]: ABUSE_REVIEW_NEXT_STEP,
	[ApiErrorCode.WorkloadAbuseRestricted]: ABUSE_REVIEW_NEXT_STEP,
	[ApiErrorCode.AccountSuspended]: CONTACT_SUPPORT_NEXT_STEP,
	[ApiErrorCode.OrganizationSuspended]: CONTACT_SUPPORT_NEXT_STEP,
	[ApiErrorCode.SanctionedRegion]: SANCTIONED_REGION_NEXT_STEP,
	[ApiErrorCode.SanctionedRegion2]: SANCTIONED_REGION_NEXT_STEP,
	[ApiErrorCode.WalletAddressSanctioned]: CONTACT_SUPPORT_NEXT_STEP,
	[ApiErrorCode.WalletSignerNotOwner]:
		'Sign with a key that is an owner of the team wallet.',
	[ApiErrorCode.GeneralSnapshotUndeletable]:
		'Delete only snapshots of your own organization.',
	[ApiErrorCode.PlatformRegistryImageForbidden]:
		'Use an image your organization pushed, or an image from another registry.',
	[ApiErrorCode.BackupRunEnded]: 'Start the backup again.',
	[ApiErrorCode.DeploymentQueueFull]:
		'Wait for a queued deployment with deployment.wait(), or remove one with deployment.cancel(), then retry.',
	[ApiErrorCode.DeploymentStillActive]:
		'End the deployment with deployment.cancel() or deployment.kill(), then delete it.',
	[ApiErrorCode.DestinationFileDeletionPending]:
		"Retry later, or pass { abandonFileDeletion: 'true' } to snapflow.destination(id).delete() to leave the files in the bucket.",
	[ApiErrorCode.ServiceMountPathTaken]:
		'Change the existing mount with service.storage.mount(id).update(), or use another path.',
	[ApiErrorCode.RateLimited]: RATE_LIMITED_NEXT_STEP,
	[ApiErrorCode.InternalError]: RETRY_LATER_NEXT_STEP,
	[ApiErrorCode.ServiceUnavailable]: RETRY_LATER_NEXT_STEP,
	[ApiErrorCode.GatewayTimeout]: RETRY_LATER_NEXT_STEP,
};

const STATUS_NEXT_STEPS: Readonly<Record<number, string>> = {
	[HttpStatus.BAD_REQUEST]: 'Correct what the message names, then retry.',
	[HttpStatus.UNAUTHORIZED]: UNAUTHORIZED_NEXT_STEP,
	[HttpStatus.PAYMENT_REQUIRED]: ADD_FUNDS_NEXT_STEP,
	[HttpStatus.FORBIDDEN]:
		'Use an API key of this organization that has the required permissions.',
	[HttpStatus.NOT_FOUND]:
		'Check the ID or name; the resource may have been deleted.',
	[HttpStatus.REQUEST_TIMEOUT]:
		'Pass a larger timeout, or run the work in the background.',
	[HttpStatus.CONFLICT]:
		'Fetch the latest state, resolve what the message names, then retry.',
	[HttpStatus.TOO_MANY_REQUESTS]: RATE_LIMITED_NEXT_STEP,
};

function isSnapflowErrorCode(code: string): code is SnapflowErrorCode {
	return Object.hasOwn(NEXT_STEPS, code);
}

export function nextStepFor(
	errorCode: string | undefined,
	statusCode: number | undefined
): string | undefined {
	if (errorCode === SESSION_ONLY_ERROR_CODE) return SESSION_ONLY_NEXT_STEP;
	if (errorCode !== undefined && isSnapflowErrorCode(errorCode)) {
		return NEXT_STEPS[errorCode];
	}
	if (statusCode === undefined) return undefined;
	if (statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
		return RETRY_LATER_NEXT_STEP;
	}
	return STATUS_NEXT_STEPS[statusCode];
}

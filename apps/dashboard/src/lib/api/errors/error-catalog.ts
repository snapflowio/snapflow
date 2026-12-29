/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiErrorCode, type BillingRestriction } from '@snapflow/api-client';
import {
	FUNDING_DIALOG_PARAM,
	FundingDialog,
} from '@snapflow/schemas/billing/constants/funding-dialog.constants';
import { PUBLIC_PRICING } from '@snapflow/schemas/billing/constants/public-pricing.constants';
import { SUPPORT_EMAIL } from '@snapflow/schemas/common/constants/support.constants';
import {
	AUTH_ERROR_CODES,
	AuthError,
	type AuthErrorCode,
} from '#lib/api/auth/auth-error-codes.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';

export const ClientErrorCode = {
	UNREACHABLE: 'SNAPFLOW_UNREACHABLE',
	TIMEOUT: 'SNAPFLOW_TIMEOUT',
	WALLET_REQUEST_REJECTED: 'SNAPFLOW_WALLET_REQUEST_REJECTED',
	WALLET_WRONG_NETWORK: 'SNAPFLOW_WALLET_WRONG_NETWORK',
	WALLET_INSUFFICIENT_GAS: 'SNAPFLOW_WALLET_INSUFFICIENT_GAS',
	WALLET_NOT_CONNECTED: 'SNAPFLOW_WALLET_NOT_CONNECTED',
	WALLET_PASSKEY_PROMPT_CLOSED: 'SNAPFLOW_WALLET_PASSKEY_PROMPT_CLOSED',
	WALLET_PASSKEY_MISSING: 'SNAPFLOW_WALLET_PASSKEY_MISSING',
} as const;

export type ClientErrorCode =
	(typeof ClientErrorCode)[keyof typeof ClientErrorCode];

export type ErrorCode = ApiErrorCode | ClientErrorCode | AuthErrorCode;

export interface ErrorCatalogAction {
	label: string;
	path: Path;
	search?: Readonly<Record<string, string>>;
}

export function errorActionHref(action: ErrorCatalogAction): string {
	const path = resolvePath(action.path);
	return action.search ? `${path}?${new URLSearchParams(action.search)}` : path;
}

export interface ErrorCatalogEntry {
	title?: string;
	message?: string;
	fallback?: string;
	action?: ErrorCatalogAction;
}

export type ErrorNotice = Required<
	Pick<ErrorCatalogEntry, 'title' | 'message' | 'action'>
>;

export const HttpStatus = {
	OK: 200,
	NO_CONTENT: 204,
	TEMPORARY_REDIRECT: 307,
	PERMANENT_REDIRECT: 308,
	BAD_REQUEST: 400,
	UNAUTHORIZED: 401,
	PAYMENT_REQUIRED: 402,
	FORBIDDEN: 403,
	NOT_FOUND: 404,
	CONFLICT: 409,
	GONE: 410,
	PAYLOAD_TOO_LARGE: 413,
	UNPROCESSABLE_ENTITY: 422,
	TOO_MANY_REQUESTS: 429,
	INTERNAL_SERVER_ERROR: 500,
	BAD_GATEWAY: 502,
	SERVICE_UNAVAILABLE: 503,
	GATEWAY_TIMEOUT: 504,
} as const;

export function isRetryableStatus(status: number | undefined): boolean {
	return status === undefined || status >= HttpStatus.INTERNAL_SERVER_ERROR;
}

const REQUEST_FAILED_MESSAGE = 'The request failed. Try again.';
const PASSKEY_PROMPT_CLOSED_MESSAGE =
	'The passkey prompt was closed or timed out. Try again.';

const ErrorAction = {
	ADD_FUNDS: {
		label: 'Add funds',
		path: Path.BILLING,
		search: { [FUNDING_DIALOG_PARAM]: FundingDialog.Deposit },
	},
	OPEN_BILLING: { label: 'Open billing', path: Path.BILLING },
	OPEN_API_KEYS: { label: 'Open API keys', path: Path.SETTINGS_API_KEYS },
	OPEN_LIMITS: { label: 'View limits', path: Path.SETTINGS_LIMITS },
	BROWSE_LISTINGS: { label: 'Browse listings', path: Path.LISTINGS },
	OPEN_SECURITY: {
		label: 'Open security settings',
		path: Path.ACCOUNT_SECURITY,
	},
	OPEN_WALLET: { label: 'Open wallet', path: Path.BILLING_WALLET },
	OPEN_HOST_PROFILE: { label: 'Open host profile', path: Path.HOST_PROFILE },
	OPEN_EARNINGS: { label: 'Open earnings', path: Path.EARNINGS },
	OPEN_ACCOUNT_CHECK: { label: 'Open account check', path: Path.ACCOUNT_CHECK },
	OPEN_SANDBOXES: { label: 'Open sandboxes', path: Path.SANDBOXES },
	OPEN_SNAPSHOTS: { label: 'Open snapshots', path: Path.SNAPSHOTS },
	OPEN_VOLUMES: { label: 'Open volumes', path: Path.VOLUMES },
	OPEN_REGISTRIES: { label: 'Open registries', path: Path.REGISTRIES },
	OPEN_SECRETS: { label: 'Open secrets', path: Path.SECRETS },
	TURN_ON_AUTOMATIC_PAYMENTS: {
		label: 'Open spending permission',
		path: Path.BILLING,
		search: { [FUNDING_DIALOG_PARAM]: FundingDialog.AutomaticPayments },
	},
} as const satisfies Record<string, ErrorCatalogAction>;

const BILLING_RESTRICTION_NOTICES = {
	[ApiErrorCode.InsufficientCredit]: {
		title: 'Not enough funds to start this',
		message:
			'Sandboxes and services start only while the balance covers an hour of everything that would then run. Deposit more USDC, then start it.',
		action: ErrorAction.ADD_FUNDS,
	},
	[ApiErrorCode.MonthlyBudgetExhausted]: {
		title: 'Monthly budget exhausted',
		message: 'Raise the budget or wait for the next period.',
		action: ErrorAction.OPEN_BILLING,
	},
	[ApiErrorCode.ApiKeyBudgetExhausted]: {
		title: 'API key compute limit reached',
		message:
			'This API key reached its 30-day compute spend limit. Raise it on the API keys page or use another key.',
		action: ErrorAction.OPEN_API_KEYS,
	},
	[ApiErrorCode.ApiKeyBudgetWouldBeExceeded]: {
		title: 'API key compute limit too close',
		message:
			"Starting this would take this API key past its compute spend limit before the next budget check. Raise the limit on the API keys page or stop some of the key's running sandboxes.",
		action: ErrorAction.OPEN_API_KEYS,
	},
	[ApiErrorCode.ApiKeyConcurrencyExhausted]: {
		title: 'API key sandbox limit reached',
		message:
			'This API key already runs as many sandboxes as its budget allows. Stop one or raise the limit on the API keys page.',
		action: ErrorAction.OPEN_API_KEYS,
	},
} as const satisfies Record<BillingRestriction, ErrorNotice>;

const ERROR_CATALOG: Readonly<Partial<Record<ErrorCode, ErrorCatalogEntry>>> = {
	[ClientErrorCode.UNREACHABLE]: {
		message: "Can't reach Snapflow. Check your connection and try again.",
	},
	[ClientErrorCode.TIMEOUT]: {
		message: 'The request took too long. Try again.',
	},
	[ApiErrorCode.BadRequest]: {
		fallback: 'The request is invalid. Check the values and try again.',
	},
	[ApiErrorCode.ValidationFailed]: {
		fallback: 'Some fields are invalid. Correct them and try again.',
	},
	[ApiErrorCode.Unauthorized]: {
		fallback: 'Your session has expired. Sign in again.',
	},
	[ApiErrorCode.PaymentRequired]: {
		fallback: 'This action needs more funds. Add funds and try again.',
		action: ErrorAction.ADD_FUNDS,
	},
	[ApiErrorCode.Forbidden]: {
		fallback:
			'You do not have permission to do this. Ask an owner or admin of the organization for access.',
	},
	[ApiErrorCode.NotFound]: {
		fallback: 'This item no longer exists or was never created.',
	},
	[ApiErrorCode.Conflict]: {
		fallback: 'This item changed in the meantime. Reload and try again.',
	},
	[ApiErrorCode.Gone]: { fallback: 'This item no longer exists.' },
	[ApiErrorCode.PayloadTooLarge]: {
		fallback: 'The upload is too large. Send a smaller file.',
	},
	[ApiErrorCode.Unprocessable]: {
		fallback: 'The request could not be processed. Check the values.',
	},
	[ApiErrorCode.RateLimited]: {
		fallback: 'Too many requests. Wait a moment and try again.',
	},
	[ApiErrorCode.InternalError]: {
		fallback: `Something went wrong on our side. Try again; if it keeps happening, contact ${SUPPORT_EMAIL}.`,
	},
	[ApiErrorCode.ServiceUnavailable]: {
		fallback: 'Snapflow is temporarily unavailable. Try again in a moment.',
	},
	[ApiErrorCode.GatewayTimeout]: {
		fallback: 'Snapflow took too long to answer. Try again in a moment.',
	},
	[ApiErrorCode.RequestFailed]: { fallback: REQUEST_FAILED_MESSAGE },
	...BILLING_RESTRICTION_NOTICES,
	[ApiErrorCode.AutomaticPaymentsRequired]: {
		title: 'Check your spending permission',
		message:
			'Your spending permission is off or its limit is too low for what you run. Allow spending or raise the limit, then try again.',
		action: ErrorAction.TURN_ON_AUTOMATIC_PAYMENTS,
	},
	[ApiErrorCode.BillingProfileRequired]: {
		title: 'Tell us who is paying',
		action: ErrorAction.ADD_FUNDS,
	},
	[ApiErrorCode.ConsumerImmediatePerformanceRequired]: {
		title: 'Ask us to start the service now',
		action: ErrorAction.ADD_FUNDS,
	},
	[ApiErrorCode.DeploymentQueueFull]: {
		message:
			'This service has too many queued deployments. Wait until some of them ran, or choose Cancel queued in the actions of its Deployments page.',
	},
	[ApiErrorCode.GitProviderNotFound]: {
		fallback: 'This git provider no longer exists.',
	},
	[ApiErrorCode.GitProviderLimitReached]: {
		fallback:
			'Your organization has the most git providers it can have. Delete one, then try again.',
	},
	[ApiErrorCode.GitProviderForbidden]: {
		fallback:
			'Only the person who added this git provider, or an owner or admin of the organization, can change it.',
	},
	[ApiErrorCode.GitProviderStateInvalid]: {
		fallback:
			'The link expired, was already used or was opened in another session. Start again.',
	},
	[ApiErrorCode.GitProviderOrganizationChanged]: {
		fallback:
			'You switched to another organization while connecting. Switch back, then start again.',
	},
	[ApiErrorCode.GitProviderAuthorizationDenied]: {
		fallback:
			'The access was not granted. Connect the provider again and approve the request.',
	},
	[ApiErrorCode.GitProviderAuthorizationFailed]: {
		fallback:
			'The git server refused the connection. Check the credentials and the redirect URL, then connect again.',
	},
	[ApiErrorCode.GitProviderInstallationInvalid]: {
		fallback:
			'GitHub does not know this installation of the app. Connect the provider to install it again.',
	},
	[ApiErrorCode.GitAccessRefused]: {
		fallback: 'The git server refused the access. Connect the provider again.',
	},
	[ApiErrorCode.GitRequestFailed]: {
		fallback: 'The git server did not answer as expected. Try again.',
	},
	[ApiErrorCode.DatabaseTlsUnsupported]: {
		message:
			'This database engine cannot serve TLS, so TLS stays off for this database.',
	},
	[ApiErrorCode.WorkloadQuotaExceeded]: { action: ErrorAction.OPEN_LIMITS },
	[ApiErrorCode.WorkloadResourceLimitExceeded]: {
		action: ErrorAction.OPEN_LIMITS,
	},
	[ApiErrorCode.SnapflowStorageCapReached]: {
		action: ErrorAction.OPEN_SANDBOXES,
	},
	[ApiErrorCode.NoAvailableMachine]: {
		action: ErrorAction.BROWSE_LISTINGS,
	},
	[ApiErrorCode.MachineUnavailable]: {
		action: ErrorAction.BROWSE_LISTINGS,
	},
	[ApiErrorCode.ServiceGpuUnavailable]: {
		message:
			'No machine this service can use has a free GPU for this rental type. Choose Interruptible or another GPU model, or change the placement.',
		action: ErrorAction.BROWSE_LISTINGS,
	},
	[ApiErrorCode.ServiceTagsNotFound]: {
		message:
			'One of these tags was deleted. Reload the page, then choose the tags again.',
	},
	[ApiErrorCode.TemplateNotFound]: {
		fallback: 'This template is no longer in the catalog.',
	},
	[ApiErrorCode.TemplateInvalid]: {
		fallback: 'This template cannot be created. Choose another template.',
	},
	[ApiErrorCode.AdminMfaRequired]: { action: ErrorAction.OPEN_SECURITY },
	[ApiErrorCode.SandboxNotFound]: { action: ErrorAction.OPEN_SANDBOXES },
	[ApiErrorCode.WorkloadErrored]: { action: ErrorAction.OPEN_SANDBOXES },
	[ApiErrorCode.SnapshotNotFound]: { action: ErrorAction.OPEN_SNAPSHOTS },
	[ApiErrorCode.SnapshotNotReady]: { action: ErrorAction.OPEN_SNAPSHOTS },
	[ApiErrorCode.SnapshotRequired]: { action: ErrorAction.OPEN_SNAPSHOTS },
	[ApiErrorCode.SnapshotDiskTooSmall]: { action: ErrorAction.OPEN_SNAPSHOTS },
	[ApiErrorCode.VolumeNotFound]: { action: ErrorAction.OPEN_VOLUMES },
	[ApiErrorCode.VolumeInUse]: { action: ErrorAction.OPEN_VOLUMES },
	[ApiErrorCode.VolumeCopyKept]: { action: ErrorAction.OPEN_VOLUMES },
	[ApiErrorCode.RegistryNotFound]: {
		action: ErrorAction.OPEN_REGISTRIES,
	},
	[ApiErrorCode.RegistryLimitReached]: {
		action: ErrorAction.OPEN_REGISTRIES,
	},
	[ApiErrorCode.SecretNameTaken]: { action: ErrorAction.OPEN_SECRETS },
	[ApiErrorCode.SecretBindingsLimitExceeded]: {
		action: ErrorAction.OPEN_SECRETS,
	},
	[ApiErrorCode.GpuTypeNotAllowed]: { action: ErrorAction.OPEN_LIMITS },
	[ApiErrorCode.PersistentWorkloadNotAllowed]: {
		action: ErrorAction.OPEN_LIMITS,
	},
	[ApiErrorCode.QuotaIncreaseRequestAlreadyPending]: {
		action: ErrorAction.OPEN_LIMITS,
	},
	[ApiErrorCode.QuotaIncreaseRequestNotPending]: {
		message: 'This request was already reviewed. Reload the queue.',
	},
	[ApiErrorCode.ApiKeyNotFound]: { action: ErrorAction.OPEN_API_KEYS },
	[ApiErrorCode.CursorInvalid]: {
		message: 'This list changed. Reload it to start from the first page.',
	},
	[ApiErrorCode.TeamWalletRequired]: {
		message: 'Create the team wallet before paying for sandboxes.',
		action: ErrorAction.OPEN_WALLET,
	},
	[ApiErrorCode.TeamWalletNotFound]: {
		message: 'Your team has no wallet yet. Create it first.',
		action: ErrorAction.OPEN_WALLET,
	},
	[ApiErrorCode.TeamWalletOwnerNotFound]: {
		message: 'This key is no longer on the team wallet. Reload the wallet.',
		action: ErrorAction.OPEN_WALLET,
	},
	[ApiErrorCode.TeamWalletOwnerChangeInvalid]: {
		action: ErrorAction.OPEN_WALLET,
	},
	[ApiErrorCode.PayoutWalletRequired]: {
		message: 'Set a payout wallet before listing machines or withdrawing.',
		action: ErrorAction.OPEN_HOST_PROFILE,
	},
	[ApiErrorCode.PayoutWalletPinned]: {
		message:
			'Machines are paid to this wallet on-chain, so it cannot be unlinked. Change the payout wallet instead; machines switch once the change takes effect.',
		action: ErrorAction.OPEN_EARNINGS,
	},
	[ApiErrorCode.PayoutNotPinned]: {
		message:
			"The machine's payout address on the payouts contract is not the organization's payout wallet yet. It pays out once the change takes effect.",
		action: ErrorAction.OPEN_EARNINGS,
	},
	[ApiErrorCode.HostWithdrawalBelowMinimum]: {
		message: `There is too little to withdraw yet. Earnings unlock ${PUBLIC_PRICING.SUPPLIER_EARNINGS_LOCK_HOURS} hours after Snapflow posts them.`,
		action: ErrorAction.OPEN_EARNINGS,
	},
	[ApiErrorCode.HostWithdrawalHeld]: {
		message: 'Payouts are stopped while Snapflow checks your details.',
		action: ErrorAction.OPEN_ACCOUNT_CHECK,
	},
	[ApiErrorCode.HostWithdrawalPayoutWalletPending]: {
		message:
			'Your payout wallet is not active on-chain yet. Withdraw once the change takes effect.',
		action: ErrorAction.OPEN_EARNINGS,
	},
	[ApiErrorCode.PayoutAddressSanctioned]: {
		message: 'This wallet cannot be used for payouts.',
		action: ErrorAction.OPEN_ACCOUNT_CHECK,
	},
	[ApiErrorCode.WalletAddressSanctioned]: {
		message: 'This wallet cannot be used to pay Snapflow.',
		action: ErrorAction.OPEN_ACCOUNT_CHECK,
	},
	[ApiErrorCode.WalletCounterpartySanctioned]: {
		message: 'This address cannot be used.',
	},
	[ApiErrorCode.SanctionsCaseOpen]: {
		message:
			'We need to check your details before this can continue. Snapflow emailed what to send.',
		action: ErrorAction.OPEN_ACCOUNT_CHECK,
	},
	[ApiErrorCode.SanctionsAppealNotAllowed]: {
		message: 'Your account has no open check to answer.',
		action: ErrorAction.OPEN_ACCOUNT_CHECK,
	},
	[ApiErrorCode.WalletCustodyCheckFailed]: {
		message: `The team wallet failed its custody check: only members of your team may control it. Contact ${SUPPORT_EMAIL}.`,
		action: ErrorAction.OPEN_WALLET,
	},
	[ApiErrorCode.CustomerRefundMarginInsufficient]: {
		message:
			'The free margin does not cover this amount. Enter a smaller amount, or try again once more is collected.',
	},
	[ApiErrorCode.CustomerRefundExceedsCharges]: {
		message: 'The amount is more than the price of the selected charges.',
	},
	[ApiErrorCode.CustomerRefundAmountRequired]: {
		message: 'Enter the charges, an amount, or both.',
	},
	[ApiErrorCode.CustomerRefundChargesNotFound]: {
		message: "Some charges do not belong to this organization's channel.",
	},
	[ApiErrorCode.CustomerRefundTeamWalletRequired]: {
		message: 'The organization has no team wallet to refund to.',
	},
	[ApiErrorCode.CustomerRefundSanctionsCase]: {
		message:
			'The organization has an open sanctions case. Nothing is paid out to its wallet until the case is closed.',
	},
	[ApiErrorCode.EarningsReductionNothingLocked]: {
		message:
			'Nothing is locked on this host key, so nothing was blocked and nothing was recorded.',
	},
	[ApiErrorCode.SanctionsMemberAccessSuspended]: {
		message:
			'Your access is paused while Snapflow reviews your account. Switch to your own organization to see the review and answer it. You can still sign out, export your data and delete your account.',
	},
	[ApiErrorCode.ConsumptionTaxPeriodUnfiled]: {
		message:
			'File the return of this quarter first. Payments are recorded against filed figures.',
	},
	[ApiErrorCode.ConsumptionTaxRemittanceExceedsDue]: {
		message:
			'The amount is more than this return still owes. Reload the page to see the current amount.',
	},
	[ApiErrorCode.ConsumptionTaxRemittanceReferenceReused]: {
		message:
			'This payment reference is already recorded for the quarter with another amount. Reverse that payment first, then record it again.',
	},
	[ApiErrorCode.ConsumptionTaxRemittanceNotReversible]: {
		message:
			'This row is a reversal. Record the payment again instead of reversing it.',
	},
	[ApiErrorCode.SanctionsCaseTransitionInvalid]: {
		message: 'The case changed since it was loaded. Reload the list.',
	},
	[ApiErrorCode.SanctionsCaseLicenceRequired]: {
		message: 'Enter the OFAC licence number.',
	},
	[ApiErrorCode.SanctionsCaseNothingToTransfer]: {
		message: 'This case holds no blocked property to move.',
	},
	[ApiErrorCode.SanctionsReleaseNotAllowed]: {
		message:
			'Blocked property is released only after the case is cleared, delisted or licensed.',
	},
	[ApiErrorCode.SanctionsReleaseWalletMissing]: {
		message: 'The host has no payout wallet to release the property to.',
	},
	[ApiErrorCode.SanctionsListSourceNotHeld]: {
		message: 'This list has no held update. Reload the page.',
	},
	[ApiErrorCode.BlockedPropertySafeUnset]: {
		message:
			'The Blocked Property Safe address is not configured, so the batch cannot be built.',
	},
	[ApiErrorCode.OfacReportAlreadyFiled]: {
		message: 'This report is already marked as filed.',
	},
	[ApiErrorCode.WalletFeeTooLow]: {
		message:
			'The network fee went up since it was quoted. Try again for a new quote.',
	},
	[ApiErrorCode.WalletFeeAboveCap]: {
		message:
			'The network fee is above what Snapflow relays right now. Try again later.',
	},
	[ApiErrorCode.WalletFeeInvalid]: {
		message:
			'The signed transaction did not pay the quoted network fee. Try again.',
	},
	[ApiErrorCode.WalletInsufficientUsdcForGas]: {
		message:
			'The team wallet needs a little USDC to pay the network fee for this transaction. Send a few dollars of USDC to the team wallet; Add funds shows its address and QR code.',
		action: ErrorAction.ADD_FUNDS,
	},
	[ApiErrorCode.SettlementChainUnavailable]: {
		message:
			'The payment network is unreachable right now. Try again in a moment.',
	},
	[ApiErrorCode.MachineNotBenchmarked]: {
		message:
			'This machine has not passed a benchmark for its current hardware yet. Request a benchmark from the verification panel first.',
	},
	[ApiErrorCode.GpuRateMismatch]: {
		message:
			'Set a GPU rate exactly when the machine has GPUs. Reload the machine and publish again.',
	},
	[ApiErrorCode.MachineRestricted]: {
		message: 'This machine is restricted, so it cannot be priced or listed.',
	},
	[ClientErrorCode.WALLET_REQUEST_REJECTED]: {
		message:
			'You declined the request in your wallet, so nothing was signed or sent.',
	},
	[ClientErrorCode.WALLET_WRONG_NETWORK]: {
		message:
			'Your wallet is on another network. Switch it to the Snapflow payment network and try again.',
	},
	[ClientErrorCode.WALLET_INSUFFICIENT_GAS]: {
		message:
			"Your wallet does not hold enough of the network's gas token to pay for this transaction. Top it up and try again.",
	},
	[ClientErrorCode.WALLET_NOT_CONNECTED]: {
		message: 'Your wallet is not connected. Connect it and try again.',
	},
	[ClientErrorCode.WALLET_PASSKEY_PROMPT_CLOSED]: {
		message:
			'The passkey prompt was closed or timed out, so nothing was signed. Try again and confirm with your passkey.',
	},
	[ClientErrorCode.WALLET_PASSKEY_MISSING]: {
		message:
			'None of your passkeys is an active key on the team wallet. Request a key and ask a team admin to approve it.',
		action: ErrorAction.OPEN_WALLET,
	},
	[AuthError.INVALID_OTP.code]: {
		message: 'Invalid verification code. Check it and try again.',
	},
	[AuthError.OTP_EXPIRED.code]: {
		message: 'The verification code has expired. Request a new one.',
	},
	[AuthError.TOO_MANY_ATTEMPTS.code]: {
		message: 'Too many failed attempts. Request a new code.',
	},
	[AuthError.INVALID_CODE.code]: {
		message:
			'Invalid code. Check your authenticator app and enter the current code.',
	},
	[AuthError.INVALID_BACKUP_CODE.code]: {
		message: 'Invalid recovery code. Check it and try again.',
	},
	[AuthError.OTP_HAS_EXPIRED.code]: {
		message: 'The code has expired. Request a new one.',
	},
	[AuthError.TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE.code]: {
		message: 'Too many failed attempts. Request a new code.',
	},
	[AuthError.ACCOUNT_TEMPORARILY_LOCKED.code]: {
		message:
			'Too many wrong codes. Try again later, or sign in with a passkey.',
	},
	[AuthError.SESSION_EXPIRED.code]: {
		message:
			'Your session has expired. Sign out and sign back in, then try again.',
	},
	[AuthError.AUTH_CANCELLED.code]: {
		message: PASSKEY_PROMPT_CLOSED_MESSAGE,
	},
	[AuthError.PASSKEY_PROMPT_ABORTED.code]: {
		message: PASSKEY_PROMPT_CLOSED_MESSAGE,
	},
	[AuthError.PASSKEY_PROMPT_CLOSED.code]: {
		message: PASSKEY_PROMPT_CLOSED_MESSAGE,
	},
	[AuthError.PREVIOUSLY_REGISTERED.code]: {
		message: 'This passkey is already registered on your account.',
		action: ErrorAction.OPEN_SECURITY,
	},
	[AuthError.PASSKEY_NOT_FOUND.code]: {
		message:
			'This passkey is not registered with Snapflow. Sign in another way, then add it again.',
	},
	[AuthError.INVITATION_NOT_FOUND.code]: {
		message: 'This invitation is invalid or no longer exists.',
	},
	[AuthError.YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION.code]: {
		message:
			'This invitation was sent to another email address. Sign in with that account to accept it.',
	},
	[AuthError.USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION.code]: {
		message: 'This person already has a pending invitation.',
	},
	[AuthError.USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION.code]: {
		message: 'This person is already a member of the organization.',
	},
	[AuthError.BANNED_USER.code]: {
		message: `This account is suspended. Contact ${SUPPORT_EMAIL} if you think this is a mistake.`,
	},
};

const STATUS_ERROR_CODES: Readonly<Record<number, ApiErrorCode>> = {
	[HttpStatus.BAD_REQUEST]: ApiErrorCode.BadRequest,
	[HttpStatus.UNAUTHORIZED]: ApiErrorCode.Unauthorized,
	[HttpStatus.PAYMENT_REQUIRED]: ApiErrorCode.PaymentRequired,
	[HttpStatus.FORBIDDEN]: ApiErrorCode.Forbidden,
	[HttpStatus.NOT_FOUND]: ApiErrorCode.NotFound,
	[HttpStatus.CONFLICT]: ApiErrorCode.Conflict,
	[HttpStatus.GONE]: ApiErrorCode.Gone,
	[HttpStatus.PAYLOAD_TOO_LARGE]: ApiErrorCode.PayloadTooLarge,
	[HttpStatus.UNPROCESSABLE_ENTITY]: ApiErrorCode.Unprocessable,
	[HttpStatus.TOO_MANY_REQUESTS]: ApiErrorCode.RateLimited,
	[HttpStatus.INTERNAL_SERVER_ERROR]: ApiErrorCode.InternalError,
	[HttpStatus.BAD_GATEWAY]: ApiErrorCode.ServiceUnavailable,
	[HttpStatus.SERVICE_UNAVAILABLE]: ApiErrorCode.ServiceUnavailable,
	[HttpStatus.GATEWAY_TIMEOUT]: ApiErrorCode.GatewayTimeout,
};

const KNOWN_ERROR_CODES: ReadonlySet<string> = new Set<string>([
	...Object.values(ApiErrorCode),
	...Object.values(ClientErrorCode),
	...AUTH_ERROR_CODES,
]);

function isKnownErrorCode(code: string | null): code is ErrorCode {
	return code !== null && KNOWN_ERROR_CODES.has(code);
}

export function catalogEntry(
	code: string | null
): ErrorCatalogEntry | undefined {
	return isKnownErrorCode(code) ? ERROR_CATALOG[code] : undefined;
}

export function billingRestrictionNotice(
	restriction: BillingRestriction
): ErrorNotice {
	return BILLING_RESTRICTION_NOTICES[restriction];
}

export function statusFallbackMessage(status: number | null): string {
	const code = status === null ? undefined : STATUS_ERROR_CODES[status];
	return (
		(code === undefined ? undefined : ERROR_CATALOG[code]?.fallback) ??
		REQUEST_FAILED_MESSAGE
	);
}

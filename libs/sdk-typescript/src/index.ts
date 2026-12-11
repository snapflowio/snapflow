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

export type {
	ApiError,
	ApiKeyBudget,
	AutoTopUp,
	CustomDomain,
	EscrowAccount,
	Exposure,
	HostEscrowBalance,
	HttpExposurePolicy,
	Location,
	MoveSandbox,
	PaymentChannel,
	PaymentChannelPage,
	PaymentVoucher,
	PaymentWallet,
	PublicSettlementConfig,
	RecoveryOwner,
	SandboxPlacementAlternative,
	SandboxPrice,
	SandboxQuote,
	SandboxTermination,
	SandboxWorkload,
	Secret,
	SecretBinding,
	SiweNonce,
	TcpExposurePolicy,
	Template,
	TemplateAvailabilityStatus,
	TemplateDeploymentCredential,
	TemplateDeploymentOutput,
	TemplateEffectiveResources,
	TemplateInput,
	TemplateInputValues,
	TemplateLicence,
	TemplateLicenceAcceptanceRequest,
	TemplateQuote,
	TemplateResourceOverrides,
	TemplateVolumeOverrides,
	UdpExposurePolicy,
	UpdateApiKeyBudget,
	UpdateAutoTopUp,
	UpdateVolume,
	UserWallet,
	VoucherDelegation,
	WalletTransaction,
} from '@snapflow/api-client';
export {
	ApiErrorCode,
	AutoTopUpStatus,
	Continent,
	ExposureDesiredState,
	ExposureKind,
	ExposureObservedState,
	ExposureVisibility,
	GpuType,
	HttpUpstreamProtocol,
	MachineCategory,
	MachineTier,
	MachineUnavailableReason,
	NetworkProtocol,
	PaymentChannelKind,
	PaymentWalletPurpose,
	PlacementKind,
	ProxyProtocol,
	RecoveryOwnerKind,
	RecoveryStatus,
	SandboxCapability,
	SandboxListSortField,
	SandboxMode,
	SandboxState,
	SandboxTerminationReason,
	SortDirection,
	TemplateDeploymentFailure,
	TemplateDeploymentPhase,
	TemplateOutputKind,
	TemplateUnavailableReason,
	VoucherLimit,
	VoucherSigningMode,
	WalletTransactionStatus,
	WhenMachineUnavailable,
} from '@snapflow/api-client';
export type {
	ChannelTerms,
	EscrowAccount as EscrowAccountState,
	HostWithdrawal,
	PayoutPin,
	SignerGrant,
	SignerScope,
} from '@snapflow/contracts/escrow';
export { channelIdOf } from '@snapflow/contracts/escrow';
export type { WebAuthnAssertion } from '@snapflow/contracts/safe';
export type {
	FileInfo,
	GitCommitInfo,
	GitStatus,
	ListBranchResponse,
	Match,
	ReplaceResult,
	SearchFilesResponse,
} from '@snapflow/toolbox-api-client';
export type {
	BillingLineItem,
	BillingReceipt,
	BillingReceiptSummary,
	SandboxBillingSummary,
} from './billing';
export { BillingService } from './billing';
export { BudgetService } from './budget';
export { CodeInterpreter } from './code-interpreter';
export { ComputerUse } from './computer-use';
export type {
	AccessibilityFindOptions,
	AccessibilityTreeOptions,
} from './computer-use/accessibility';
export { Accessibility } from './computer-use/accessibility';
export { Display } from './computer-use/display';
export { Keyboard } from './computer-use/keyboard';
export { Mouse } from './computer-use/mouse';
export type {
	ScreenshotOptions,
	ScreenshotRegion,
} from './computer-use/screenshot';
export { Screenshot } from './computer-use/screenshot';
export type { DesktopLink, DesktopLinkOptions } from './desktop-link';
export type { SnapflowErrorCode } from './errors/error-catalog';
export { SdkErrorCode } from './errors/error-catalog';
export {
	SnapflowMachineUnavailableError,
	SnapflowPriceAboveMaximumError,
	SnapflowPriceChangedError,
} from './errors/sandbox-placement-error';
export {
	EscrowTransactionOutcome,
	SnapflowEscrowError,
	SnapflowVoucherRejectedError,
	VoucherRejectionReason,
} from './errors/settlement-error';
export type {
	ResponseHeaders,
	SnapflowAbortError,
	SnapflowErrorOptions,
	SnapflowRequestError,
} from './errors/snapflow-error';
export {
	isAbortError,
	SnapflowAuthenticationError,
	SnapflowAuthorizationError,
	SnapflowConflictError,
	SnapflowConnectionError,
	SnapflowError,
	SnapflowNotFoundError,
	SnapflowRateLimitError,
	SnapflowSandboxTimeoutError,
	SnapflowTimeoutError,
	SnapflowValidationError,
} from './errors/snapflow-error';
export {
	SnapflowWalletCancelledError,
	SnapflowWalletError,
} from './errors/wallet-error';
export { FileSystem } from './file-system';
export type {
	DownloadMetadata,
	DownloadProgress,
	DownloadStreamOptions,
	FileDownloadErrorDetails,
	FileDownloadRequest,
	FileDownloadResponse,
	FilePermissionsParams,
	FileUpload,
	UploadProgress,
	UploadSource,
	UploadStreamOptions,
} from './file-system.types';
export type { GitCommitResponse, GitHistoryPage } from './git';
export { Git } from './git';
export type { HostMachine } from './host-machine';
export { HostMachineService } from './host-machine';
export { Image } from './image';
export type {
	Context as ImageContext,
	PipInstallOptions,
	PyprojectOptions,
} from './image.types';
export type { Position as LspPosition } from './lsp-server';
export { LspLanguageId, LspServer } from './lsp-server';
export { Ports } from './ports';
export { Process } from './process';
export * from './process.types';
export * from './pty-handle';
export type { DockerRegistry } from './registry';
export { RegistryService } from './registry';
export { Sandbox } from './sandbox';
export type {
	CreateExposureParams,
	ExposurePolicy,
	UpdateExposureParams,
} from './sandbox/sandbox-exposures';
export { SandboxExposures } from './sandbox/sandbox-exposures';
export type { SandboxSecretBindingSet } from './sandbox/sandbox-secret-bindings';
export { SandboxSecretBindings } from './sandbox/sandbox-secret-bindings';
export type {
	ListSandboxesQuery,
	StartSandboxOptions,
	StopSandboxOptions,
} from './sandbox.types';
export type { SecretVersion, SecretVersionPage } from './secret';
export { SecretService } from './secret';
export type {
	DelegatedPaymentsSetup,
	PaymentChannelQuery,
} from './settlement';
export { SettlementService } from './settlement';
export type { SignedDepositAuthorization } from './settlement/deposit-authorization';
export { DEPOSIT_AUTHORIZATION_LIFETIME_SECONDS } from './settlement/deposit-authorization';
export type {
	AutoTopUpFrequency,
	AutoTopUpSetup,
	AutoTopUpTerms,
	DepositAuthorizationOptions,
	DepositOptions,
	EscrowContracts,
	EscrowOptions,
	EscrowSetup,
} from './settlement/escrow';
export { autoTopUpInterval, Escrow } from './settlement/escrow';
export { PERMIT_LIFETIME_SECONDS } from './settlement/escrow-permit';
export type {
	EscrowClients,
	EscrowExecutor,
	EscrowExecutorClients,
	EscrowPublicClient,
	EscrowStep,
	EscrowWalletClient,
} from './settlement/escrow-transaction';
export { walletExecutor } from './settlement/escrow-transaction';
export type {
	AutoTopUpState,
	EscrowAutoTopUpLimits,
	SignerAuthorization,
	SignerLimitRaise,
} from './settlement/escrow-types';
export type {
	GeneratedSessionKey,
	SessionKeySource,
} from './settlement/session-key';
export {
	generateSessionKey,
	SIGNER_PROOF_LIFETIME_SECONDS,
	sessionKeyAuthorization,
	toSessionKeyAccount,
} from './settlement/session-key';
export type { VoucherSignerOptions } from './settlement/voucher-signer';
export {
	CHANNEL_RETENTION_MILLISECONDS,
	DEFAULT_VOUCHER_POLL_INTERVAL_MILLISECONDS,
	VoucherSigner,
} from './settlement/voucher-signer';
export { VOUCHER_CLOCK_SKEW_SECONDS } from './settlement/voucher-verification';
export { Snapflow } from './snapflow';
export type { CreateSandboxParams } from './snapflow/create-sandbox-request';
export { DEFAULT_SANDBOX_MODE } from './snapflow/create-sandbox-request';
export type {
	CountryCode,
	CreateSandboxBaseParams,
	CreateSandboxFromImageParams,
	CreateSandboxFromSnapshotParams,
	CreateSandboxOptions,
	FlexiblePlacement,
	LocationCode,
	PinnedPlacement,
	Placement,
	QuoteSandboxParams,
	Resources,
	SnapflowConfig,
	SnapshotBuildResources,
	SnapshotResources,
	VolumeMount,
} from './snapflow.types';
export { CodeLanguage } from './snapflow.types';
export type {
	CreateSnapshotOptions,
	CreateSnapshotParams,
	Snapshot,
	SnapshotPage,
} from './snapshot';
export { SnapshotService } from './snapshot';
export { TemplateService } from './template';
export type {
	DeleteTemplateDeploymentOptions,
	DeployTemplateOptions,
	DeployTemplateParams,
	ListTemplateDeploymentsQuery,
	QuoteTemplateParams,
	TemplateWaitOptions,
	UpdateTemplateDeploymentParams,
	UpgradeTemplateDeploymentParams,
} from './template.types';
export { TemplateDeployWaitFor } from './template.types';
export {
	DEFAULT_TEMPLATE_TIMEOUT_SECONDS,
	TemplateDeployment,
} from './template-deployment';
export type { TemplateDeploymentFailureDetails } from './template-deployment-error';
export { SnapflowTemplateDeploymentError } from './template-deployment-error';
export { TemplateDeploymentService } from './template-deployments';
export type {
	BarChart,
	BarData,
	BoxAndWhiskerChart,
	BoxAndWhiskerData,
	Chart,
	Chart2D,
	ChartElement,
	CompositeChart,
	LineChart,
	PieChart,
	PieData,
	PointChart,
	PointData,
	ScatterChart,
} from './types/charts';
export { ChartType } from './types/charts';
export type {
	ExecutionError,
	ExecutionResult,
	OutputMessage,
	RunCodeOptions,
} from './types/code-interpreter';
export type { ExecuteResponse } from './types/execute-response';
export * from './types/pty';
export type { AbortOptions } from './utils/async';
export type { IdempotentOperationOptions } from './utils/idempotency';
export { createRetryingFetch } from './utils/retrying-fetch';
export { DEFAULT_SANDBOX_TIMEOUT_SECONDS } from './utils/timeout';
export type { Volume, VolumePage } from './volume';
export { VolumeService } from './volume';
export type {
	BrowserPasskeySignerOptions,
	PasskeyAssertion,
	PasskeyRequestOptions,
	PasskeySignature,
	PasskeySigner,
} from './wallet/passkey-signer';
export {
	browserPasskeySigner,
	passkeySignature,
	signWithPasskey,
	webAuthnAssertionOf,
} from './wallet/passkey-signer';
export type { SiweSigner } from './wallet/payment-wallet-service';
export {
	PaymentWalletService,
	siweLinkMessage,
} from './wallet/payment-wallet-service';
export type { RecoveryPhrase } from './wallet/recovery-phrase';
export {
	generateRecoveryPhrase,
	RECOVERY_PHRASE_WORDS,
	recoveryPhraseAccount,
} from './wallet/recovery-phrase';
export type {
	SafeExecutorOptions,
	SafeRelay,
} from './wallet/safe-executor';
export { safeExecutor } from './wallet/safe-executor';
export type {
	ContractCall,
	SafeTarget,
	VerifiedWalletTransaction,
	WalletFeeLimits,
} from './wallet/wallet-call';
export { safeCallOf, usdcTransfer } from './wallet/wallet-call';
export type {
	EscrowExecutorOptions,
	PreparedRecoveryOwner,
	PreparedWalletCall,
	RecoveryOwnerOptions,
	WalletExecuteOptions,
	WalletFeeConfirmation,
	WalletSubmitOptions,
	WalletTransactionWaitOptions,
} from './wallet/wallet-service';
export {
	DEFAULT_WALLET_POLL_INTERVAL_MILLISECONDS,
	WalletService,
} from './wallet/wallet-service';
export type { WebhookEndpoint } from './webhook';
export { WebhookService } from './webhook';

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package workload

import (
	"context"
	"errors"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const TimingTotal = "total"

const (
	ErrorCodeRuntimeMissing         = "RUNTIME_MISSING"
	ErrorCodeSnapshotUnavailable    = "SNAPSHOT_UNAVAILABLE"
	ErrorCodeSnapshotDigestMismatch = "SNAPSHOT_DIGEST_MISMATCH"
	ErrorCodeMachineBusy            = "MACHINE_BUSY"
)

type Classification struct {
	Code      apiclient.JobErrorCode
	Phase     apiclient.JobLifecyclePhase
	Retryable bool
}

func Succeeded() Classification {
	return Classification{Code: apiclient.JobErrorCodeNone, Phase: apiclient.JobLifecyclePhaseWorkload}
}

func insufficientCapacity() Classification {
	return Classification{
		Code: apiclient.JobErrorCodeInsufficientCapacity, Phase: apiclient.JobLifecyclePhaseAdmission, Retryable: true,
	}
}

func machineIOFailed() Classification {
	return Classification{
		Code: apiclient.JobErrorCodeHostIoFailed, Phase: apiclient.JobLifecyclePhaseStorage, Retryable: true,
	}
}

func guestStorageExhausted() Classification {
	return Classification{Code: apiclient.JobErrorCodeGuestStorageExhausted, Phase: apiclient.JobLifecyclePhaseWorkload}
}

func tenantImageInvalid() Classification {
	return Classification{Code: apiclient.JobErrorCodeImageInvalid, Phase: apiclient.JobLifecyclePhaseImage}
}

func IsTenantInput(err error) bool {
	return errors.Is(err, microvm.ErrInvalidBuildContext) || errors.Is(err, microvm.ErrRegistryRefused)
}

func IsCommandFailure(err error) bool {
	return microvm.HasCode(err, microvm.CodeCommandFailed, microvm.CodeCommandTimedOut)
}

func workloadSaveFailed() Classification {
	return Classification{
		Code: apiclient.JobErrorCodeWorkloadSaveFailed, Phase: apiclient.JobLifecyclePhaseWorkload, Retryable: true,
	}
}

func unclassified() Classification {
	return Classification{Code: apiclient.JobErrorCodeUnknown, Phase: apiclient.JobLifecyclePhaseUnknown}
}

func deadlineExceeded() Classification {
	return Classification{
		Code: apiclient.JobErrorCodeDeadlineExceeded, Phase: apiclient.JobLifecyclePhaseUnknown, Retryable: true,
	}
}

func cancelled() Classification {
	return Classification{
		Code: apiclient.JobErrorCodeCancelled, Phase: apiclient.JobLifecyclePhaseUnknown, Retryable: true,
	}
}

type errorCoder interface {
	error
	ErrorCode() string
}

func classifyDaemonCode(code string) Classification {
	switch code {
	case InvalidRequestErrorCode:
		return Classification{Code: apiclient.JobErrorCodeInvalidRequest, Phase: apiclient.JobLifecyclePhaseAdmission}
	case ErrorCodeRuntimeMissing:
		return Classification{Code: apiclient.JobErrorCodeRuntimeMissing, Phase: apiclient.JobLifecyclePhaseWorkload}
	case ErrorCodeMachineBusy:
		return Classification{
			Code: apiclient.JobErrorCodeMachineBusy, Phase: apiclient.JobLifecyclePhaseAdmission, Retryable: true,
		}
	case ErrorCodeSnapshotUnavailable:
		return Classification{
			Code: apiclient.JobErrorCodeImageUnavailable, Phase: apiclient.JobLifecyclePhaseImage, Retryable: true,
		}
	case ErrorCodeSnapshotDigestMismatch:
		return Classification{
			Code: apiclient.JobErrorCodeSnapshotCorrupt, Phase: apiclient.JobLifecyclePhaseStorage, Retryable: true,
		}
	default:
		return unclassified()
	}
}

func classifyEngineCode(code microvm.Code) Classification {
	switch code {
	case microvm.CodeInvalidRequest:
		return Classification{Code: apiclient.JobErrorCodeInvalidRequest, Phase: apiclient.JobLifecyclePhaseAdmission}
	case microvm.CodeStaleAssignment:
		return Classification{Code: apiclient.JobErrorCodeStaleAssignment, Phase: apiclient.JobLifecyclePhaseAdmission}
	case microvm.CodeNotFound:
		return Classification{Code: apiclient.JobErrorCodeNotFound, Phase: apiclient.JobLifecyclePhaseWorkload}
	case microvm.CodePlatformBundleFetchFailed:
		return Classification{
			Code: apiclient.JobErrorCodePlatformBundleFetchFailed, Phase: apiclient.JobLifecyclePhaseImage, Retryable: true,
		}
	case microvm.CodePlatformBundleMountFailed:
		return Classification{
			Code: apiclient.JobErrorCodePlatformBundleMountFailed, Phase: apiclient.JobLifecyclePhaseGuestService, Retryable: true,
		}
	case microvm.CodeGuestCredentialUnavailable:
		return Classification{Code: apiclient.JobErrorCodeGuestAuthenticationFailed, Phase: apiclient.JobLifecyclePhaseGuestService}
	case microvm.CodeShapeExceedsCapacity:
		return Classification{Code: apiclient.JobErrorCodeInsufficientCapacity, Phase: apiclient.JobLifecyclePhaseAdmission}
	case microvm.CodeInsufficientCPU, microvm.CodeInsufficientMemory, microvm.CodeInsufficientDisk,
		microvm.CodeInsufficientGPU, microvm.CodeInsufficientNetwork, microvm.CodeInsufficientSnapshotDisk:
		return insufficientCapacity()
	case microvm.CodeWorkloadSaveFailed:
		return workloadSaveFailed()
	case microvm.CodeInvalidBuildContext, microvm.CodeRegistryRefused, microvm.CodeImageNotFound, microvm.CodeRegistryUnauthorized:
		return classifyImageCode(code)
	case microvm.CodeCommandFailed, microvm.CodeCommandTimedOut, microvm.CodeObjectTooLarge, microvm.CodeObjectCorrupt:
		return classifyCommandCode(code)
	case microvm.CodeBuildFailed, microvm.CodeBuildTimedOut, microvm.CodeBuildSourceUnavailable:
		return classifyBuildCode(code)
	case microvm.CodeRestoreFailed, microvm.CodeRestoreSnapshotIncompatible, microvm.CodeRestoreVMMExited,
		microvm.CodeRestoreResourceBusy, microvm.CodeRestoreCleanupIncomplete, microvm.CodeRestoreGuestNotReady,
		microvm.CodeVMMExitedDuringSnapshot:
		return classifyRestoreCode(code)
	case microvm.CodeInvalidRestartPolicy, microvm.CodeSpecificationConflict, microvm.CodeCreateIncomplete,
		microvm.CodeImageIncompatible, microvm.CodeEmulationUnavailable, microvm.CodeWorkloadStartFailed,
		microvm.CodeInvalidState, microvm.CodeUnsupported, microvm.CodeUnavailable, microvm.CodeForkTargetConflict,
		microvm.CodeForkTargetIncomplete, microvm.CodeSnapshotSourceMismatch, microvm.CodeStandbySnapshotMissing,
		microvm.CodeStandbySnapshotNotOwned, microvm.CodeGPUAssignmentFailed, microvm.CodePlatformBundleNotConfigured,
		microvm.CodePlatformBundleMutable, microvm.CodePlatformBundleUnavailable, microvm.CodePlatformBundleDigestMismatch,
		microvm.CodeInstancesRunning:
		return unclassified()
	}
	return unclassified()
}

func classifyImageCode(code microvm.Code) Classification {
	switch code {
	case microvm.CodeImageNotFound:
		return Classification{Code: apiclient.JobErrorCodeImageUnavailable, Phase: apiclient.JobLifecyclePhaseImage}
	case microvm.CodeRegistryUnauthorized:
		return Classification{
			Code: apiclient.JobErrorCodeImageUnavailable, Phase: apiclient.JobLifecyclePhaseImage, Retryable: true,
		}
	default:
		return tenantImageInvalid()
	}
}

func classifyBuildCode(code microvm.Code) Classification {
	classification := Classification{Phase: apiclient.JobLifecyclePhaseImage}
	switch code {
	case microvm.CodeBuildTimedOut:
		classification.Code = apiclient.JobErrorCodeBuildTimedOut
	case microvm.CodeBuildSourceUnavailable:
		classification.Code = apiclient.JobErrorCodeBuildSourceUnavailable
	default:
		classification.Code = apiclient.JobErrorCodeBuildFailed
	}
	return classification
}

func classifyCommandCode(code microvm.Code) Classification {
	classification := Classification{Phase: apiclient.JobLifecyclePhaseWorkload}
	switch code {
	case microvm.CodeCommandTimedOut:
		classification.Code = apiclient.JobErrorCodeCommandTimedOut
	case microvm.CodeObjectTooLarge:
		classification.Code = apiclient.JobErrorCodeObjectTooLarge
	case microvm.CodeObjectCorrupt:
		classification.Code = apiclient.JobErrorCodeObjectCorrupt
	default:
		classification.Code = apiclient.JobErrorCodeCommandFailed
	}
	return classification
}

func classifyRestoreCode(code microvm.Code) Classification {
	switch code {
	case microvm.CodeRestoreResourceBusy, microvm.CodeVMMExitedDuringSnapshot:
		return Classification{
			Code: apiclient.JobErrorCodeRuntimeUnavailable, Phase: apiclient.JobLifecyclePhaseStorage, Retryable: true,
		}
	case microvm.CodeRestoreSnapshotIncompatible:
		return Classification{Code: apiclient.JobErrorCodeSnapshotIncompatible, Phase: apiclient.JobLifecyclePhaseHypervisor}
	case microvm.CodeRestoreCleanupIncomplete:
		return machineIOFailed()
	case microvm.CodeRestoreGuestNotReady:
		return Classification{
			Code: apiclient.JobErrorCodeGuestNotReady, Phase: apiclient.JobLifecyclePhaseGuestReadiness, Retryable: true,
		}
	default:
		return Classification{Code: apiclient.JobErrorCodeRestoreFailed, Phase: apiclient.JobLifecyclePhaseHypervisor}
	}
}

type ConvergenceFailure struct {
	Result *apiclient.ConvergenceResult
	Reason string
}

func (failure ConvergenceFailure) Error() string { return failure.Reason }

func (failure ConvergenceFailure) classification() Classification {
	return Classification{
		Code:      failure.Result.ErrorCode,
		Phase:     failure.Result.Phase,
		Retryable: failure.Result.Retryable,
	}
}

func Classify(err error) Classification {
	switch {
	case err == nil:
		return Succeeded()
	case errors.Is(err, context.DeadlineExceeded):
		return deadlineExceeded()
	case errors.Is(err, context.Canceled):
		return cancelled()
	}
	var failure ConvergenceFailure
	if errors.As(err, &failure) && failure.Result != nil {
		return failure.classification()
	}
	if storageExhausted(err) {
		return machineIOFailed()
	}
	if IsTenantInput(err) {
		return tenantImageInvalid()
	}
	if GuestStorageExhausted(err) {
		return guestStorageExhausted()
	}
	var coded errorCoder
	var engine *microvm.Error
	switch {
	case errors.As(err, &coded) && (!errors.As(err, &engine) || errors.As(coded, &engine)):
		return classifyDaemonCode(coded.ErrorCode())
	case errors.As(err, &engine):
		return classifyEngineCode(engine.Code)
	}
	return unclassified()
}

func DurationMilliseconds(duration time.Duration) float64 {
	return float64(duration.Microseconds()) / float64(time.Millisecond/time.Microsecond)
}

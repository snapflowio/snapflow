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
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	machinev1alpha1 "github.com/snapflowio/snapflow/libs/machine-proto/gen/go/machine/v1alpha1"
)

const (
	PhaseAdmission      = "admission"
	PhaseImage          = "image"
	PhaseStorage        = "storage"
	PhaseGuestReadiness = "guest_readiness"
	PhaseGuestService   = "guest_service"
	PhaseHypervisor     = "hypervisor"
	PhaseWorkload       = "workload"
	PhaseUnknown        = "unknown"
	TimingTotal         = "total"
)

const (
	ErrorCodeRuntimeMissing         = "RUNTIME_MISSING"
	ErrorCodeSnapshotUnavailable    = "SNAPSHOT_UNAVAILABLE"
	ErrorCodeSnapshotDigestMismatch = "SNAPSHOT_DIGEST_MISMATCH"
	ErrorCodeMachineBusy            = "MACHINE_BUSY"
)

type Classification struct {
	Code      machinev1alpha1.MachineErrorCode
	Phase     string
	Retryable bool
}

func Succeeded() Classification {
	return Classification{Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_NONE, Phase: PhaseWorkload}
}

func insufficientCapacity() Classification {
	return Classification{
		Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_INSUFFICIENT_CAPACITY, Phase: PhaseAdmission, Retryable: true,
	}
}

func machineIOFailed() Classification {
	return Classification{
		Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_HOST_IO_FAILED, Phase: PhaseStorage, Retryable: true,
	}
}

func guestStorageExhausted() Classification {
	return Classification{Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_GUEST_NOT_READY, Phase: PhaseWorkload}
}

func tenantImageInvalid() Classification {
	return Classification{Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_IMAGE_INVALID, Phase: PhaseImage}
}

func IsTenantInput(err error) bool {
	return errors.Is(err, microvm.ErrInvalidBuildContext) || errors.Is(err, microvm.ErrRegistryRefused)
}

func unclassified() Classification {
	return Classification{Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_UNKNOWN, Phase: PhaseUnknown}
}

func deadlineExceeded() Classification {
	return Classification{
		Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_DEADLINE_EXCEEDED, Phase: PhaseUnknown, Retryable: true,
	}
}

func cancelled() Classification {
	return Classification{
		Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_CANCELLED, Phase: PhaseUnknown, Retryable: true,
	}
}

type errorCoder interface {
	error
	ErrorCode() string
}

func classifyDaemonCode(code string) Classification {
	switch code {
	case InvalidRequestErrorCode:
		return Classification{Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_INVALID_REQUEST, Phase: PhaseAdmission}
	case ErrorCodeRuntimeMissing:
		return Classification{Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_RUNTIME_MISSING, Phase: PhaseWorkload}
	case ErrorCodeMachineBusy:
		return Classification{
			Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_MACHINE_BUSY, Phase: PhaseAdmission, Retryable: true,
		}
	case ErrorCodeSnapshotUnavailable:
		return Classification{
			Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_IMAGE_UNAVAILABLE, Phase: PhaseImage, Retryable: true,
		}
	case ErrorCodeSnapshotDigestMismatch:
		return Classification{
			Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_SNAPSHOT_CORRUPT, Phase: PhaseStorage, Retryable: true,
		}
	default:
		return unclassified()
	}
}

func classifyEngineCode(code microvm.Code) Classification {
	//exhaustive:enforce
	switch code {
	case microvm.CodeInvalidRequest:
		return Classification{Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_INVALID_REQUEST, Phase: PhaseAdmission}
	case microvm.CodeStaleAssignment:
		return Classification{Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_STALE_ASSIGNMENT, Phase: PhaseAdmission}
	case microvm.CodeNotFound:
		return Classification{Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_NOT_FOUND, Phase: PhaseWorkload}
	case microvm.CodePlatformBundleFetchFailed:
		return Classification{
			Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_PLATFORM_BUNDLE_FETCH_FAILED, Phase: PhaseImage, Retryable: true,
		}
	case microvm.CodePlatformBundleMountFailed:
		return Classification{
			Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_PLATFORM_BUNDLE_MOUNT_FAILED, Phase: PhaseGuestService, Retryable: true,
		}
	case microvm.CodeGuestCredentialUnavailable:
		return Classification{Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_GUEST_AUTHENTICATION_FAILED, Phase: PhaseGuestService}
	case microvm.CodeShapeExceedsCapacity:
		return Classification{Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_INSUFFICIENT_CAPACITY, Phase: PhaseAdmission}
	case microvm.CodeInsufficientCPU, microvm.CodeInsufficientMemory, microvm.CodeInsufficientDisk,
		microvm.CodeInsufficientGPU, microvm.CodeInsufficientNetwork, microvm.CodeInsufficientSnapshotDisk:
		return insufficientCapacity()
	case microvm.CodeInvalidBuildContext, microvm.CodeRegistryRefused:
		return tenantImageInvalid()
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

func classifyRestoreCode(code microvm.Code) Classification {
	switch code {
	case microvm.CodeRestoreResourceBusy, microvm.CodeVMMExitedDuringSnapshot:
		return Classification{
			Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_RUNTIME_UNAVAILABLE, Phase: PhaseStorage, Retryable: true,
		}
	case microvm.CodeRestoreSnapshotIncompatible:
		return Classification{Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_SNAPSHOT_INCOMPATIBLE, Phase: PhaseHypervisor}
	case microvm.CodeRestoreCleanupIncomplete:
		return machineIOFailed()
	case microvm.CodeRestoreGuestNotReady:
		return Classification{
			Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_GUEST_NOT_READY, Phase: PhaseGuestReadiness, Retryable: true,
		}
	default:
		return Classification{Code: machinev1alpha1.MachineErrorCode_MACHINE_ERROR_CODE_RESTORE_FAILED, Phase: PhaseHypervisor}
	}
}

type ConvergenceFailure struct {
	Result *machinev1alpha1.ConvergenceResult
	Reason string
}

func (failure ConvergenceFailure) Error() string { return failure.Reason }

func (failure ConvergenceFailure) classification() Classification {
	return Classification{
		Code:      failure.Result.GetErrorCode(),
		Phase:     failure.Result.GetPhase(),
		Retryable: failure.Result.GetRetryable(),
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
	if errors.Is(err, syscall.ENOSPC) {
		return machineIOFailed()
	}
	if IsTenantInput(err) {
		return tenantImageInvalid()
	}
	var problem *guest.ControlProblem
	if errors.As(err, &problem) && IsRecoverable(problem.Message) {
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

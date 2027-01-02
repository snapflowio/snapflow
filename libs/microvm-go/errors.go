// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package microvm

import (
	"errors"
	"fmt"
)

type Code string

const (
	CodeInvalidRequest               Code = "MICROVM_INVALID_REQUEST"
	CodeNotFound                     Code = "MICROVM_NOT_FOUND"
	CodeStaleAssignment              Code = "MICROVM_ASSIGNMENT_GENERATION_STALE"
	CodeInsufficientCPU              Code = "MICROVM_INSUFFICIENT_CPU"
	CodeInsufficientMemory           Code = "MICROVM_INSUFFICIENT_MEMORY"
	CodeInsufficientDisk             Code = "MICROVM_INSUFFICIENT_DISK"
	CodeInsufficientGPU              Code = "MICROVM_INSUFFICIENT_GPU"
	CodeInsufficientNetwork          Code = "MICROVM_INSUFFICIENT_NETWORK"
	CodeInsufficientSnapshotDisk     Code = "MICROVM_INSUFFICIENT_SNAPSHOT_DISK"
	CodeShapeExceedsCapacity         Code = "MICROVM_RESOURCE_SHAPE_EXCEEDS_CAPACITY"
	CodeInvalidRestartPolicy         Code = "MICROVM_INVALID_RESTART_POLICY"
	CodeSpecificationConflict        Code = "MICROVM_INSTANCE_SPECIFICATION_CONFLICT"
	CodeCreateIncomplete             Code = "MICROVM_INSTANCE_CREATE_INCOMPLETE"
	CodeImageIncompatible            Code = "MICROVM_IMAGE_INCOMPATIBLE"
	CodeEmulationUnavailable         Code = "MICROVM_PLATFORM_EMULATION_UNAVAILABLE"
	CodeWorkloadStartFailed          Code = "MICROVM_WORKLOAD_START_FAILED"
	CodeWorkloadSaveFailed           Code = "MICROVM_WORKLOAD_SAVE_FAILED"
	CodeInvalidState                 Code = "MICROVM_INVALID_STATE"
	CodeUnsupported                  Code = "MICROVM_UNSUPPORTED"
	CodeUnavailable                  Code = "MICROVM_UNAVAILABLE"
	CodeForkTargetConflict           Code = "MICROVM_FORK_TARGET_CONFLICT"
	CodeForkTargetIncomplete         Code = "MICROVM_FORK_TARGET_INCOMPLETE"
	CodeSnapshotSourceMismatch       Code = "MICROVM_SNAPSHOT_SOURCE_MISMATCH"
	CodeStandbySnapshotMissing       Code = "MICROVM_STANDBY_SNAPSHOT_MISSING"
	CodeStandbySnapshotNotOwned      Code = "MICROVM_STANDBY_SNAPSHOT_NOT_OWNED"
	CodeRestoreFailed                Code = "MICROVM_RESTORE_FAILED"
	CodeRestoreSnapshotIncompatible  Code = "MICROVM_RESTORE_SNAPSHOT_INCOMPATIBLE"
	CodeRestoreVMMExited             Code = "MICROVM_RESTORE_VMM_EXITED"
	CodeRestoreResourceBusy          Code = "MICROVM_RESTORE_EXTERNAL_RESOURCE_BUSY"
	CodeRestoreCleanupIncomplete     Code = "MICROVM_RESTORE_PROCESS_CLEANUP_INCOMPLETE"
	CodeRestoreGuestNotReady         Code = "MICROVM_RESTORE_GUEST_NOT_READY"
	CodeVMMExitedDuringSnapshot      Code = "MICROVM_VMM_EXITED_DURING_SNAPSHOT"
	CodeGPUAssignmentFailed          Code = "MICROVM_GPU_ASSIGNMENT_FAILED"
	CodeGuestCredentialUnavailable   Code = "MICROVM_GUEST_SERVICE_CREDENTIAL_UNAVAILABLE"
	CodePlatformBundleNotConfigured  Code = "PLATFORM_BUNDLE_NOT_CONFIGURED"
	CodePlatformBundleMutable        Code = "PLATFORM_BUNDLE_REFERENCE_NOT_IMMUTABLE"
	CodePlatformBundleUnavailable    Code = "PLATFORM_BUNDLE_PLATFORM_UNAVAILABLE"
	CodePlatformBundleFetchFailed    Code = "PLATFORM_BUNDLE_FETCH_FAILED"
	CodePlatformBundleDigestMismatch Code = "PLATFORM_BUNDLE_DIGEST_MISMATCH"
	CodePlatformBundleMountFailed    Code = "PLATFORM_BUNDLE_MOUNT_FAILED"
	CodeInvalidBuildContext          Code = "MICROVM_INVALID_BUILD_CONTEXT"
	CodeRegistryRefused              Code = "MICROVM_REGISTRY_ADDRESS_REFUSED"
	CodeImageNotFound                Code = "MICROVM_IMAGE_NOT_FOUND"
	CodeRegistryUnauthorized         Code = "MICROVM_REGISTRY_UNAUTHORIZED"
	CodeCommandFailed                Code = "MICROVM_COMMAND_FAILED"
	CodeCommandTimedOut              Code = "MICROVM_COMMAND_TIMED_OUT"
	CodeObjectTooLarge               Code = "MICROVM_OBJECT_TOO_LARGE"
	CodeObjectCorrupt                Code = "MICROVM_OBJECT_CORRUPT"
	CodeBuildFailed                  Code = "MICROVM_BUILD_FAILED"
	CodeBuildTimedOut                Code = "MICROVM_BUILD_TIMED_OUT"
	CodeBuildSourceUnavailable       Code = "MICROVM_BUILD_SOURCE_UNAVAILABLE"
)

var (
	ErrNotFound            = &Error{Code: CodeNotFound}
	ErrInvalidState        = &Error{Code: CodeInvalidState}
	ErrStaleAssignment     = &Error{Code: CodeStaleAssignment}
	ErrInvalidBuildContext = &Error{Code: CodeInvalidBuildContext}
	ErrRegistryRefused     = &Error{Code: CodeRegistryRefused}
)

var ErrConfinementViolated = errors.New("breaks the confinement of its workload")

type Error struct {
	Code Code
	Op   string
	Err  error
}

func Errorf(code Code, op, format string, args ...any) error {
	return &Error{Code: code, Op: op, Err: fmt.Errorf(format, args...)}
}

func WithCause(code Code, op, message string, cause error) error {
	return &Error{Code: code, Op: op, Err: &causedError{message: message, cause: cause}}
}

func CodeOf(err error) (Code, bool) {
	var coded *Error
	if !errors.As(err, &coded) {
		return "", false
	}
	return coded.Code, true
}

func HasCode(err error, codes ...Code) bool {
	for _, code := range codes {
		if errors.Is(err, &Error{Code: code}) {
			return true
		}
	}
	return false
}

func (e *Error) Error() string {
	message := string(e.Code)
	if e.Err != nil {
		message = e.Err.Error()
	}
	if e.Op == "" {
		return message
	}
	return e.Op + ": " + message
}

func (e *Error) Unwrap() error { return e.Err }

func (e *Error) Is(target error) bool {
	sentinel, ok := target.(*Error)
	return ok && sentinel.Op == "" && sentinel.Err == nil && sentinel.Code == e.Code
}

type causedError struct {
	message string
	cause   error
}

func (e *causedError) Error() string { return e.message }

func (e *causedError) Unwrap() error { return e.cause }

func Detail(err error) string {
	caused, ok := errors.AsType[*causedError](err)
	if !ok || caused.cause == nil {
		return err.Error()
	}
	return err.Error() + ": " + Detail(caused.cause)
}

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

package templates

import (
	"errors"

	"github.com/snapflowio/microvm-go"
)

var (
	errInUse       = errors.New("runtime template is in use")
	errReclaiming  = errors.New("runtime template seed is being reclaimed")
	ErrNotPrepared = errors.New("runtime template is not prepared")
	errDeferred    = errors.New("runtime template preparation is deferred until the machine has idle capacity")

	errSeedPreempted   = errors.New("a workload needed the capacity held by the template seed")
	errMemberPreempted = errors.New("a workload needed the capacity held by the template pool member")
	errMachineBusy     = errors.New("the machine is admitting workloads")
	errNoSeedCapacity  = errors.New("the machine lacks free capacity for the seed")
)

type UnavailableError struct {
	cause error
}

func (e *UnavailableError) Error() string { return e.cause.Error() }

func (e *UnavailableError) Unwrap() error { return e.cause }

func Unavailable(cause error) error {
	if cause == nil {
		return nil
	}
	return &UnavailableError{cause: cause}
}

type NotPreparedError struct {
	KeyID       string
	Key         Key
	SeedRequest microvm.CreateRequest
}

func (e *NotPreparedError) Error() string { return ErrNotPrepared.Error() }

func (e *NotPreparedError) Unwrap() error { return ErrNotPrepared }

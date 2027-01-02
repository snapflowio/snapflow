// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the license at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

//go:build linux

package topology

import (
	"errors"
	"fmt"
	"sync"
	"unsafe"

	"golang.org/x/sys/unix"
)

type coreSharing struct {
	scheduled bool
	everyone  bool
}

var detectCoreSharing = sync.OnceValues(func() (coreSharing, error) { //nolint:gochecknoglobals // the kernel and the CPU layout do not change while the process runs
	cores, err := Cores()
	if err != nil {
		return coreSharing{}, err
	}
	if ThreadsPerCore(cores) == 1 {
		return coreSharing{everyone: true}, nil
	}
	scheduled, err := coreSchedulingSupported()
	if err != nil {
		return coreSharing{}, err
	}
	return coreSharing{scheduled: scheduled, everyone: scheduled}, nil
})

func SharesCoresAcrossGroups() (bool, error) {
	sharing, err := detectCoreSharing()
	return sharing.everyone, err
}

func CoreScheduling() (bool, error) {
	sharing, err := detectCoreSharing()
	return sharing.scheduled, err
}

func coreSchedulingSupported() (bool, error) {
	var cookie uint64
	err := unix.Prctl(unix.PR_SCHED_CORE, unix.PR_SCHED_CORE_GET, 0, unix.PR_SCHED_CORE_SCOPE_THREAD, uintptr(unsafe.Pointer(&cookie)))
	if errors.Is(err, unix.EINVAL) || errors.Is(err, unix.ENODEV) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("check core scheduling support: %w", err)
	}
	return true, nil
}

func IsolateSiblings() error {
	if err := unix.Prctl(unix.PR_SCHED_CORE, unix.PR_SCHED_CORE_CREATE, 0, unix.PR_SCHED_CORE_SCOPE_THREAD_GROUP, 0); err != nil {
		return fmt.Errorf("keep other VMs off the sibling threads: %w", err)
	}
	return nil
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package install

import (
	"errors"
	"fmt"
	"path/filepath"
	"strings"

	"github.com/snapflowio/common-go/pkg/processlock"
)

type MachineLease struct {
	lock *processlock.Lock
}

func AcquireMachineLease(runtimeRoot string) (*MachineLease, error) {
	root := filepath.Clean(strings.TrimSpace(runtimeRoot))
	if !filepath.IsAbs(root) {
		return nil, errors.New("runtime root must be absolute")
	}
	lock, err := processlock.Acquire(root, daemonLockName)
	if err != nil {
		return nil, fmt.Errorf("acquire Snapflow process lease: %w", err)
	}
	return &MachineLease{lock: lock}, nil
}

func (lease *MachineLease) Close() error {
	if lease == nil || lease.lock == nil {
		return nil
	}
	lock := lease.lock
	lease.lock = nil
	return lock.Close()
}

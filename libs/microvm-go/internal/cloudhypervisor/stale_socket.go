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

package cloudhypervisor

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strings"

	"github.com/snapflowio/microvm-go/internal/fileio"
)

var ErrSocketBusy = errors.New("VMM socket is still in use")

func RemoveStaleSocket(ctx context.Context, path, instanceID string) error {
	path = strings.TrimSpace(path)
	if path == "" {
		return nil
	}
	if _, err := os.Lstat(path); err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil
		}
		return err
	}
	if process, err := ResolveProcess(ctx, path, instanceID); err == nil && process.Running() {
		return fmt.Errorf("%w: socket %s is owned by process %d", ErrSocketBusy, path, process.PID)
	}
	if IsSocketInUse(ctx, path) {
		return fmt.Errorf("%w: socket %s accepts connections but its owner could not be verified", ErrSocketBusy, path)
	}
	return fileio.Remove(path, "stale socket "+path)
}

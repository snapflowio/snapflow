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

package vm

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go/internal/guest/log"
)

const (
	consoleLogTrimInterval = time.Minute
	consoleLogMaxBytes     = 64 << 20
	consoleLogKeepBytes    = 16 << 20
)

func (l *Launcher) SuperviseConsoleLogs(ctx context.Context, listInstanceIDs func() ([]string, error)) {
	ticker := time.NewTicker(consoleLogTrimInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
		if err := l.trimConsoleLogs(listInstanceIDs); err != nil {
			l.logger.WarnContext(ctx, "could not cap microVM console logs", "error", err)
		}
	}
}

func (l *Launcher) trimConsoleLogs(listInstanceIDs func() ([]string, error)) error {
	instanceIDs, err := listInstanceIDs()
	if err != nil {
		return fmt.Errorf("list instances for console log capping: %w", err)
	}
	var failures []error
	for _, instanceID := range instanceIDs {
		for _, path := range []string{
			l.paths.InstanceAppLog(instanceID),
			l.paths.InstanceVMMLog(instanceID),
			l.paths.InstanceVMMEvents(instanceID),
		} {
			if err := guestlog.Trim(path, consoleLogMaxBytes, consoleLogKeepBytes); err != nil {
				failures = append(failures, err)
			}
		}
	}
	return errors.Join(failures...)
}

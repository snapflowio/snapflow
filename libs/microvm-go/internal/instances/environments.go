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

package instances

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"reflect"
	"sync"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

type environmentState struct {
	mu      sync.Mutex
	applied []microvm.Environment
}

func (m *Manager) SetEnvironments(ctx context.Context, environments []microvm.Environment) error {
	if err := microvm.ValidateEnvironments(environments); err != nil {
		return microvm.Errorf(microvm.CodeInvalidRequest, operationSetEnvironments, "%w", err)
	}
	m.environments.mu.Lock()
	defer m.environments.mu.Unlock()
	if reflect.DeepEqual(environments, m.environments.applied) {
		return nil
	}
	encoded, err := json.Marshal(environments)
	if err != nil {
		return fmt.Errorf("encode environments: %w", err)
	}
	if err := fileio.WriteAtomic(m.paths.SystemEnvironments(), encoded, fileio.PrivateFile); err != nil {
		return fmt.Errorf("persist environments: %w", err)
	}
	m.environments.applied = environments
	if err := m.networks.SetEnvironments(ctx, environments); err != nil {
		return fmt.Errorf("apply environments: %w", err)
	}
	return nil
}

func (m *Manager) restoreEnvironments(ctx context.Context) error {
	encoded, err := os.ReadFile(m.paths.SystemEnvironments())
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("read persisted environments: %w", err)
	}
	var environments []microvm.Environment
	if err := json.Unmarshal(encoded, &environments); err != nil {
		return fmt.Errorf("decode persisted environments: %w", err)
	}
	m.environments.mu.Lock()
	defer m.environments.mu.Unlock()
	m.environments.applied = environments
	return m.networks.SetEnvironments(ctx, environments)
}

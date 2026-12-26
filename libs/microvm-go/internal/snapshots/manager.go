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

package snapshots

import (
	"log/slog"
	"sync"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

type Persister interface {
	PersistState(metadata *instancestore.Record, next microvm.State) error
}

type Config struct {
	Paths      datadir.Layout
	VMMVersion string
	Admission  *admission.Controller
	Background *sync.WaitGroup
	Persist    Persister
	Logger     *slog.Logger
}

type Manager struct {
	paths      datadir.Layout
	store      Store
	vmmVersion string
	admission  *admission.Controller
	background *sync.WaitGroup
	persist    Persister
	logger     *slog.Logger
}

func NewManager(config Config) *Manager {
	return &Manager{
		paths:      config.Paths,
		store:      NewStore(config.Paths),
		vmmVersion: config.VMMVersion,
		admission:  config.Admission,
		background: config.Background,
		persist:    config.Persist,
		logger:     config.Logger,
	}
}

func (m *Manager) Store() Store {
	return m.store
}

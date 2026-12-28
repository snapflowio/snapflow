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
//
// Adapted from isolagent (https://github.com/kipinasoftware/isolagent),
// commit 95d6daca64d1199485b484bf447f733bf226322f, src/internal/vm/hcs_windows.go,
// licensed under the Apache License, Version 2.0. Modified by Snapflow.

//go:build windows

package hcs

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sync"
	"time"
	"unsafe"

	"github.com/Microsoft/go-winio/pkg/guid"
	"golang.org/x/sys/windows"
)

const (
	basicPropertiesQuery      = `{"PropertyTypes":[]}`
	statisticsPropertiesQuery = `{"PropertyTypes":["Statistics"]}`
	nanosecondsPer100ns       = 100
)

type system struct {
	api    *computeCore
	guard  sync.RWMutex
	handle uintptr
	exits  *exitSubscription
}

func createSystem(ctx context.Context, api *computeCore, id guid.GUID, document computeSystem) (*system, error) {
	configuration, err := encodeDocument(document)
	if err != nil {
		return nil, err
	}
	identifier, err := windows.UTF16PtrFromString(id.String())
	if err != nil {
		return nil, fmt.Errorf("encode the compute system ID: %w", err)
	}
	created := &system{api: api, exits: newExitSubscription()}
	_, err = api.run(ctx, "create the compute system", func(operation uintptr) uintptr {
		return invoke(api.createComputeSystem, pointer(identifier), pointer(configuration), operation, 0, uintptr(unsafe.Pointer(&created.handle)))
	})
	if err == nil {
		err = created.subscribe()
	}
	if err != nil {
		return nil, errors.Join(err, created.discard(context.WithoutCancel(ctx)))
	}
	return created, nil
}

func encodeDocument(document any) (*uint16, error) {
	encoded, err := json.Marshal(document)
	if err != nil {
		return nil, fmt.Errorf("encode a Host Compute Service document: %w", err)
	}
	text, err := windows.UTF16PtrFromString(string(encoded))
	if err != nil {
		return nil, fmt.Errorf("encode a Host Compute Service document: %w", err)
	}
	return text, nil
}

func (s *system) subscribe() error {
	if err := resultError(invoke(s.api.setSystemCallback, s.handle, 0, s.exits.key, systemCallback())); err != nil {
		return operationError("subscribe to compute system events", err, "")
	}
	return nil
}

func (s *system) discard(ctx context.Context) error {
	defer s.close()
	if s.handle == 0 {
		return nil
	}
	return s.terminate(ctx)
}

func (s *system) issue(ctx context.Context, name string, call func(operation uintptr) uintptr) (string, error) {
	s.guard.RLock()
	defer s.guard.RUnlock()
	if s.handle == 0 {
		return "", fmt.Errorf("%s: %w", name, errClosed)
	}
	return s.api.run(ctx, name, call)
}

func (s *system) start(ctx context.Context) error {
	_, err := s.issue(ctx, "start the compute system", func(operation uintptr) uintptr {
		return invoke(s.api.startComputeSystem, s.handle, operation, 0)
	})
	return err
}

func (s *system) terminate(ctx context.Context) error {
	_, err := s.issue(ctx, "terminate the compute system", func(operation uintptr) uintptr {
		return invoke(s.api.terminateComputeSystem, s.handle, operation, 0)
	})
	if alreadyStopped(err) {
		return nil
	}
	return err
}

func (s *system) properties(ctx context.Context, query string, properties any) error {
	encoded, err := windows.UTF16PtrFromString(query)
	if err != nil {
		return fmt.Errorf("encode the compute system query: %w", err)
	}
	document, err := s.issue(ctx, "read the compute system properties", func(operation uintptr) uintptr {
		return invoke(s.api.getSystemProperties, s.handle, operation, pointer(encoded))
	})
	if err != nil {
		return err
	}
	if err := json.Unmarshal([]byte(document), properties); err != nil {
		return fmt.Errorf("decode the compute system properties: %w", err)
	}
	return nil
}

func (s *system) processorTime(ctx context.Context) (time.Duration, error) {
	var properties struct {
		Statistics *struct {
			Processor *struct {
				TotalRuntime100ns uint64 `json:"TotalRuntime100ns"`
			} `json:"Processor"`
		} `json:"Statistics"`
	}
	if err := s.properties(ctx, statisticsPropertiesQuery, &properties); err != nil {
		return 0, err
	}
	if properties.Statistics == nil || properties.Statistics.Processor == nil {
		return 0, errors.New("the compute system reported no processor statistics")
	}
	return time.Duration(properties.Statistics.Processor.TotalRuntime100ns * nanosecondsPer100ns), nil
}

func (s *system) runtimeID(ctx context.Context) (guid.GUID, error) {
	var properties struct {
		RuntimeID string `json:"RuntimeId"`
	}
	if err := s.properties(ctx, basicPropertiesQuery, &properties); err != nil {
		return guid.GUID{}, err
	}
	identifier, err := guid.FromString(properties.RuntimeID)
	if err != nil {
		return guid.GUID{}, fmt.Errorf("parse the compute system runtime ID %q: %w", properties.RuntimeID, err)
	}
	if identifier == (guid.GUID{}) {
		return guid.GUID{}, errors.New("the compute system has no runtime ID")
	}
	return identifier, nil
}

func (s *system) close() {
	s.guard.Lock()
	defer s.guard.Unlock()
	if s.handle != 0 {
		invoke(s.api.closeComputeSystem, s.handle)
		s.handle = 0
	}
	s.exits.cancel()
}

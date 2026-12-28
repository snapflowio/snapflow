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
	"errors"
	"fmt"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	operationTimeout      = time.Minute
	operationPollInterval = 250 * time.Millisecond
)

func (api *computeCore) run(ctx context.Context, name string, issue func(operation uintptr) uintptr) (string, error) {
	if err := context.Cause(ctx); err != nil {
		return "", fmt.Errorf("%s: %w", name, err)
	}
	operation := invoke(api.createOperation, 0, 0)
	if operation == 0 {
		return "", fmt.Errorf("%s: the Host Compute Service could not allocate an operation", name)
	}
	defer invoke(api.closeOperation, operation)
	if err := resultError(issue(operation)); err != nil {
		return "", operationError(name, err, "")
	}
	waitCtx, cancel := context.WithTimeout(ctx, operationTimeout)
	defer cancel()
	return api.await(waitCtx, name, operation)
}

func (api *computeCore) await(ctx context.Context, name string, operation uintptr) (string, error) {
	for {
		var result *uint16
		status := invoke(api.waitForOperationResult, operation, uintptr(operationPollInterval.Milliseconds()), uintptr(unsafe.Pointer(&result)))
		document, releaseErr := takeString(result)
		err := resultError(status)
		if err == nil {
			return document, releaseErr
		}
		if !errors.Is(err, errOperationTimeout) {
			return document, errors.Join(operationError(name, err, document), releaseErr)
		}
		if cause := context.Cause(ctx); cause != nil {
			return "", errors.Join(fmt.Errorf("%s: %w", name, cause), releaseErr)
		}
	}
}

func takeString(text *uint16) (string, error) {
	if text == nil {
		return "", nil
	}
	value := windows.UTF16PtrToString(text)
	if _, err := windows.LocalFree(windows.Handle(unsafe.Pointer(text))); err != nil {
		return value, fmt.Errorf("release a Host Compute Service result: %w", err)
	}
	return value, nil
}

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
	"encoding/json"
	"errors"
	"fmt"

	"golang.org/x/sys/windows"
)

const (
	hresultFailureBit     = 0x80000000
	hresultFacilityMask   = 0x1fff0000
	hresultFacilityWin32  = 0x00070000
	hresultWin32CodeMask  = 0xffff
	errHyperVNotInstalled = windows.Errno(0x80370102)
	errSystemNotFound     = windows.Errno(0x8037010E)
	errSystemStopped      = windows.Errno(0x80370110)
	errServiceUnavailable = windows.Errno(0x80370114)
	errOperationTimeout   = windows.Errno(0x80370118)
	errAccessDenied       = windows.Errno(0x8037011B)
)

var (
	ErrUnavailable  = errors.New("the Windows Host Compute Service is not available")
	ErrAccessDenied = errors.New("this account may not use the Windows Host Compute Service; run as an administrator or as a member of Hyper-V Administrators")
	errClosed       = errors.New("the virtual machine handle is closed")
)

func resultError(result uintptr) error {
	code := uint32(result)
	if code&hresultFailureBit == 0 {
		return nil
	}
	if code&hresultFacilityMask == hresultFacilityWin32 {
		return windows.Errno(code & hresultWin32CodeMask)
	}
	return windows.Errno(code)
}

func operationError(name string, err error, document string) error {
	switch {
	case errors.Is(err, errAccessDenied), errors.Is(err, windows.ERROR_ACCESS_DENIED):
		err = fmt.Errorf("%w: %w", ErrAccessDenied, err)
	case errors.Is(err, errHyperVNotInstalled), errors.Is(err, errServiceUnavailable):
		err = fmt.Errorf("%w: %w", ErrUnavailable, err)
	}
	if detail := errorDetail(document); detail != "" {
		return fmt.Errorf("%s: %w: %s", name, err, detail)
	}
	return fmt.Errorf("%s: %w", name, err)
}

func errorDetail(document string) string {
	var result struct {
		ErrorMessage string
	}
	if err := json.Unmarshal([]byte(document), &result); err != nil || result.ErrorMessage == "" {
		return document
	}
	return result.ErrorMessage
}

func alreadyStopped(err error) bool {
	return errors.Is(err, errSystemStopped) || errors.Is(err, errSystemNotFound)
}

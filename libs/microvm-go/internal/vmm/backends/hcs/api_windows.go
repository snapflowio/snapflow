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
	"fmt"
	"unsafe"

	"golang.org/x/sys/windows"
)

const computeCoreLibrary = "computecore.dll"

type computeCore struct {
	createOperation        *windows.LazyProc
	closeOperation         *windows.LazyProc
	waitForOperationResult *windows.LazyProc
	createComputeSystem    *windows.LazyProc
	setSystemCallback      *windows.LazyProc
	startComputeSystem     *windows.LazyProc
	modifyComputeSystem    *windows.LazyProc
	terminateComputeSystem *windows.LazyProc
	closeComputeSystem     *windows.LazyProc
	getSystemProperties    *windows.LazyProc
	grantVMAccess          *windows.LazyProc
	revokeVMAccess         *windows.LazyProc
}

func loadComputeCore() (*computeCore, error) {
	library := windows.NewLazySystemDLL(computeCoreLibrary)
	api := &computeCore{
		createOperation:        library.NewProc("HcsCreateOperation"),
		closeOperation:         library.NewProc("HcsCloseOperation"),
		waitForOperationResult: library.NewProc("HcsWaitForOperationResult"),
		createComputeSystem:    library.NewProc("HcsCreateComputeSystem"),
		setSystemCallback:      library.NewProc("HcsSetComputeSystemCallback"),
		startComputeSystem:     library.NewProc("HcsStartComputeSystem"),
		modifyComputeSystem:    library.NewProc("HcsModifyComputeSystem"),
		terminateComputeSystem: library.NewProc("HcsTerminateComputeSystem"),
		closeComputeSystem:     library.NewProc("HcsCloseComputeSystem"),
		getSystemProperties:    library.NewProc("HcsGetComputeSystemProperties"),
		grantVMAccess:          library.NewProc("HcsGrantVmAccess"),
		revokeVMAccess:         library.NewProc("HcsRevokeVmAccess"),
	}
	for _, procedure := range []*windows.LazyProc{
		api.createOperation, api.closeOperation, api.waitForOperationResult,
		api.createComputeSystem, api.setSystemCallback, api.startComputeSystem,
		api.modifyComputeSystem, api.terminateComputeSystem, api.closeComputeSystem,
		api.getSystemProperties, api.grantVMAccess, api.revokeVMAccess,
	} {
		if err := procedure.Find(); err != nil {
			return nil, fmt.Errorf("%w: load %s from %s: %w", ErrUnavailable, procedure.Name, computeCoreLibrary, err)
		}
	}
	return api, nil
}

//go:uintptrescapes
func invoke(procedure *windows.LazyProc, arguments ...uintptr) uintptr {
	result, _, _ := procedure.Call(arguments...) //nolint:errcheck // these functions report failure in their result; the thread's last error is undefined
	return result
}

func pointer(text *uint16) uintptr {
	return uintptr(unsafe.Pointer(text))
}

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

//go:build windows

package snapshots

import (
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

const unsupportedSnapshot = "microVM snapshots are not supported on Windows"

func fileIdentity(string) (instancestore.FileIdentity, error) {
	return instancestore.FileIdentity{}, microvm.Errorf(microvm.CodeUnsupported, OperationStandby, unsupportedSnapshot)
}

func ShareFile(string) error {
	return microvm.Errorf(microvm.CodeUnsupported, OperationStandby, unsupportedSnapshot)
}

func IsSharedFile(string) (bool, error) {
	return false, microvm.Errorf(microvm.CodeUnsupported, OperationStandby, unsupportedSnapshot)
}

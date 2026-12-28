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

package hcs

import (
	"context"
)

const (
	gpuResourcePath  = "VirtualMachine/ComputeTopology/Gpu"
	requestUpdate    = "Update"
	assignListedGPUs = "List"
	anyGPUPartition  = 0xffff
)

type modifyRequest struct {
	ResourcePath string
	RequestType  string
	Settings     gpuSettings
}

type gpuSettings struct {
	AssignmentMode         string
	AssignmentRequest      map[string]uint16
	AllowVendorExtension   bool
	DisableGdiAcceleration bool
	DisablePresentation    bool
}

func (s *system) shareGPUs(ctx context.Context, names []string) error {
	requested := make(map[string]uint16, len(names))
	for _, name := range names {
		requested[name] = anyGPUPartition
	}
	configuration, err := encodeDocument(modifyRequest{
		ResourcePath: gpuResourcePath,
		RequestType:  requestUpdate,
		Settings: gpuSettings{
			AssignmentMode:         assignListedGPUs,
			AssignmentRequest:      requested,
			AllowVendorExtension:   true,
			DisableGdiAcceleration: true,
			DisablePresentation:    true,
		},
	})
	if err != nil {
		return err
	}
	_, err = s.issue(ctx, "share the GPUs with the compute system", func(operation uintptr) uintptr {
		return invoke(s.api.modifyComputeSystem, s.handle, operation, pointer(configuration), 0)
	})
	return err
}

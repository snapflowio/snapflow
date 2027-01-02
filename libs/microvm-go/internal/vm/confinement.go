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

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

const operationVerifyConfinement = "verify instance confinement"

func (v *VM) VerifyConfinement(ctx context.Context) error {
	inspector, ok := v.launcher.backend.(vmm.ConfinementInspector)
	if !ok {
		return microvm.RequireFeature(false, operationVerifyConfinement, "proving the confinement of a running workload")
	}
	identity, err := v.launcher.identities.Assign(v.spec.ID)
	if err != nil {
		return err
	}
	return inspector.InspectConfinement(v.Process(ctx), identity)
}

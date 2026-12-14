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

package admission

import "github.com/snapflowio/microvm-go"

const (
	operationAdmitAssignment = "admit assignment"
	unassertedGeneration     = 0
)

func RequireGeneration(generation int) error {
	if generation <= unassertedGeneration {
		return microvm.Errorf(
			microvm.CodeInvalidRequest,
			operationAdmitAssignment,
			"assignment generation %d must be positive",
			generation,
		)
	}
	return nil
}

func AdvancesGeneration(instanceID string, current, requested int) (bool, error) {
	if requested < unassertedGeneration {
		return false, microvm.Errorf(
			microvm.CodeInvalidRequest,
			operationAdmitAssignment,
			"assignment generation %d must not be negative",
			requested,
		)
	}
	if requested == unassertedGeneration || requested == current {
		return false, nil
	}
	if requested < current {
		return false, microvm.Errorf(
			microvm.CodeStaleAssignment,
			operationAdmitAssignment,
			"instance %s assignment generation %d is older than persisted generation %d",
			instanceID,
			requested,
			current,
		)
	}
	return true, nil
}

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

package transition

import (
	"fmt"

	"github.com/snapflowio/microvm-go"
)

type requestedTransitionPolicy struct {
	allowed   map[microvm.State]struct{}
	satisfied map[microvm.State]struct{}
}

func requestedTransitionPolicies() map[transitionOperation]requestedTransitionPolicy {
	return map[transitionOperation]requestedTransitionPolicy{
		TransitionStart: newRequestedTransitionPolicy(
			[]microvm.State{microvm.StatePaused, microvm.StateStandby, microvm.StateStopped, microvm.StateError},
			[]microvm.State{microvm.StateStarted},
		),
		TransitionStop: newRequestedTransitionPolicy(
			[]microvm.State{
				microvm.StateStarted,
				microvm.StatePaused,
				microvm.StateStandby,
				microvm.StateStopping,
				microvm.StateError,
			},
			[]microvm.State{microvm.StateStopped},
		),
		TransitionDestroy: newRequestedTransitionPolicy(
			[]microvm.State{
				microvm.StateCreating,
				microvm.StateRestoring,
				microvm.StateDestroying,
				microvm.StateStarted,
				microvm.StatePaused,
				microvm.StateStandby,
				microvm.StateStopped,
				microvm.StateStarting,
				microvm.StateStopping,
				microvm.StateResizing,
				microvm.StateError,
				microvm.StatePullingImage,
			},
			[]microvm.State{microvm.StateDestroyed},
		),
		TransitionResize: newRequestedTransitionPolicy(
			[]microvm.State{microvm.StateStopped},
			nil,
		),
		TransitionPause: newRequestedTransitionPolicy(
			[]microvm.State{microvm.StateStarted},
			[]microvm.State{microvm.StatePaused},
		),
		TransitionResume: newRequestedTransitionPolicy(
			[]microvm.State{microvm.StatePaused, microvm.StateStandby},
			[]microvm.State{microvm.StateStarted},
		),
		TransitionStandby: newRequestedTransitionPolicy(
			[]microvm.State{microvm.StateStarted},
			[]microvm.State{microvm.StateStandby},
		),
		TransitionRestore: newRequestedTransitionPolicy(
			[]microvm.State{microvm.StateStandby},
			[]microvm.State{microvm.StateStarted},
		),
		transitionCreateSnapshot: newRequestedTransitionPolicy(
			[]microvm.State{microvm.StateStarted, microvm.StateStopped, microvm.StateError},
			nil,
		),
		TransitionExportImage: newRequestedTransitionPolicy(
			[]microvm.State{microvm.StateStarted, microvm.StateStopped},
			nil,
		),
		TransitionFork: newRequestedTransitionPolicy(
			[]microvm.State{microvm.StateStarted, microvm.StateStandby, microvm.StateStopped, microvm.StateError},
			nil,
		),
	}
}

func newRequestedTransitionPolicy(allowed, satisfied []microvm.State) requestedTransitionPolicy {
	return requestedTransitionPolicy{
		allowed:   runtimeStateSet(allowed),
		satisfied: runtimeStateSet(satisfied),
	}
}

func runtimeStateSet(states []microvm.State) map[microvm.State]struct{} {
	set := make(map[microvm.State]struct{}, len(states))
	for _, runtimeState := range states {
		set[runtimeState] = struct{}{}
	}
	return set
}

func ValidateRequestedTransition(operation transitionOperation, current microvm.State) error {
	policy, ok := requestedTransitionPolicies()[operation]
	if !ok {
		return fmt.Errorf("requested transition policy is not defined for operation %q", operation)
	}
	if _, ok := policy.allowed[current]; ok {
		return nil
	}
	if _, ok := policy.satisfied[current]; ok {
		return nil
	}
	return microvm.Errorf(
		microvm.CodeInvalidState,
		string(operation),
		"operation %s is not valid while the instance is %s",
		operation,
		current,
	)
}

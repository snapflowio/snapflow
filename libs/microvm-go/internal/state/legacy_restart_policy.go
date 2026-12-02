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

package state

import (
	"encoding/json"
	"fmt"

	"github.com/snapflowio/microvm-go/restartpolicy"
	"github.com/snapflowio/microvm-go/types"
)

type restartPolicyEncodingProbe struct {
	RawRequest struct {
		RestartPolicy json.RawMessage `json:"restartPolicy"`
	} `json:"rawRequest"`
}

func upgradeLegacyRestartPolicy(data []byte, metadata *InstanceMetadata) error {
	var probe restartPolicyEncodingProbe
	if err := json.Unmarshal(data, &probe); err != nil {
		return fmt.Errorf("probe restart policy encoding: %w", err)
	}
	if len(probe.RawRequest.RestartPolicy) == 0 {
		return nil
	}
	legacy, err := restartpolicy.LegacyEncoded(probe.RawRequest.RestartPolicy)
	if err != nil || !legacy {
		return err
	}
	digest, err := types.CreateRequestIntentDigest(metadata.RawRequest)
	if err != nil {
		return fmt.Errorf("recompute intent digest: %w", err)
	}
	if metadata.Identity.IntentDigest == metadata.RawRequest.Identity.IntentDigest {
		metadata.Identity.IntentDigest = digest
	}
	metadata.RawRequest.Identity.IntentDigest = digest
	return nil
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandboxruntime

import (
	"bytes"
	"encoding/json"
	"fmt"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func toMicroVMWorkload(spec *apiclient.SandboxWorkload) (*guest.WorkloadSpec, error) {
	if spec == nil {
		return nil, nil
	}
	encoded, err := json.Marshal(spec)
	if err != nil {
		return nil, fmt.Errorf("encode the sandbox workload spec: %w", err)
	}
	decoder := json.NewDecoder(bytes.NewReader(encoded))
	decoder.DisallowUnknownFields()
	converted := &guest.WorkloadSpec{}
	if err := decoder.Decode(converted); err != nil {
		return nil, fmt.Errorf("convert the sandbox workload spec: %w", err)
	}
	return converted, nil
}

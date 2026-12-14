// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package benchmark

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"time"

	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/tunnel-go/canonicaljson"
)

const signatureField = "signature"

func sign(
	identity *state.Identity,
	challenge *apiclient.BenchmarkMachinePayload,
	benchmarkImage string,
	measurements *apiclient.BenchmarkMeasurements,
	inventory *apiclient.HostInventory,
	signedAt time.Time,
) (*apiclient.BenchmarkMachineResult, error) {
	result := &apiclient.BenchmarkMachineResult{
		BenchmarkId: challenge.BenchmarkId, Measurements: *measurements, HostInventory: *inventory,
		MachineKeyId: identity.KeyID, SignedAt: signedAt, BenchmarkImage: benchmarkImage,
	}
	payload, err := SignedPayload(result)
	if err != nil {
		return nil, err
	}
	encodedSignature, err := identity.SignPayload(payload)
	if err != nil {
		return nil, fmt.Errorf("sign the machine benchmark result: %w", err)
	}
	if result.Signature, err = base64.RawURLEncoding.DecodeString(encodedSignature); err != nil {
		return nil, fmt.Errorf("decode the machine benchmark signature: %w", err)
	}
	return result, nil
}

func SignedPayload(result *apiclient.BenchmarkMachineResult) ([]byte, error) {
	encoded, err := json.Marshal(result)
	if err != nil {
		return nil, fmt.Errorf("encode the machine benchmark result: %w", err)
	}
	decoder := json.NewDecoder(bytes.NewReader(encoded))
	decoder.UseNumber()
	fields := map[string]any{}
	if err := decoder.Decode(&fields); err != nil {
		return nil, fmt.Errorf("decode the machine benchmark result: %w", err)
	}
	delete(fields, signatureField)
	payload, err := canonicaljson.Marshal(fields)
	if err != nil {
		return nil, fmt.Errorf("canonicalize the machine benchmark result: %w", err)
	}
	return payload, nil
}

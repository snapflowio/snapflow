// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package workload

import (
	"encoding/json"
	"fmt"

	"github.com/snapflowio/tunnel-go/canonicaljson"
)

func CanonicalDigest(value any) (string, error) {
	digest, err := canonicaljson.SHA256(value)
	if err != nil {
		return "", fmt.Errorf("digest canonical JSON: %w", err)
	}
	return digest, nil
}

func matchingDigest(field, digest string, raw json.RawMessage) error {
	calculated, err := CanonicalDigest(raw)
	if err != nil {
		return err
	}
	if calculated != digest {
		return fmt.Errorf("%s %s does not match the content digest %s", field, digest, calculated)
	}
	return nil
}

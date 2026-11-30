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

package restartpolicy

import (
	"bytes"
	"encoding/json"
	"fmt"
	"time"
)

const (
	jsonStringQuote = '"'
	jsonNull        = "null"
)

type encodedPolicy struct {
	Backoff     json.RawMessage `json:"backoff"`
	MaxBackoff  json.RawMessage `json:"maxBackoff"`
	MaxAttempts int             `json:"maxAttempts"`
	StableAfter json.RawMessage `json:"stableAfter"`
}

func (policy *Policy) UnmarshalJSON(data []byte) error {
	var encoded encodedPolicy
	if err := json.Unmarshal(data, &encoded); err != nil {
		return fmt.Errorf("decode restart policy: %w", err)
	}
	backoff, err := decodeDuration(encoded.Backoff)
	if err != nil {
		return fmt.Errorf("decode restart backoff: %w", err)
	}
	maxBackoff, err := decodeDuration(encoded.MaxBackoff)
	if err != nil {
		return fmt.Errorf("decode restart max backoff: %w", err)
	}
	stableAfter, err := decodeDuration(encoded.StableAfter)
	if err != nil {
		return fmt.Errorf("decode restart stable period: %w", err)
	}
	*policy = Policy{
		Backoff:     backoff,
		MaxBackoff:  maxBackoff,
		MaxAttempts: encoded.MaxAttempts,
		StableAfter: stableAfter,
	}
	return nil
}

func LegacyEncoded(data []byte) (bool, error) {
	var encoded encodedPolicy
	if err := json.Unmarshal(data, &encoded); err != nil {
		return false, fmt.Errorf("decode restart policy: %w", err)
	}
	for _, field := range []json.RawMessage{encoded.Backoff, encoded.MaxBackoff, encoded.StableAfter} {
		if isJSONString(field) {
			return true, nil
		}
	}
	return false, nil
}

func decodeDuration(raw json.RawMessage) (time.Duration, error) {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || string(trimmed) == jsonNull {
		return 0, nil
	}
	if !isJSONString(trimmed) {
		var nanoseconds int64
		if err := json.Unmarshal(trimmed, &nanoseconds); err != nil {
			return 0, err
		}
		return time.Duration(nanoseconds), nil
	}
	var text string
	if err := json.Unmarshal(trimmed, &text); err != nil {
		return 0, err
	}
	return time.ParseDuration(text)
}

func isJSONString(raw json.RawMessage) bool {
	trimmed := bytes.TrimSpace(raw)
	return len(trimmed) > 0 && trimmed[0] == jsonStringQuote
}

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

package vmspec

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go/guest"
)

const (
	internalCredentialBytes = 32
	hostnameIDLength        = 12
	machineIDBytes          = 16
	hostnamePrefix          = "snapflow-"
	fallbackHostname        = hostnamePrefix + "instance"
)

type Identity struct {
	GenerationID            string
	ControlAuthToken        string
	RestoreControlAuthToken string
	GuestServiceTokens      map[string]string
}

func NewIdentity(services []guest.Service) (Identity, error) {
	controlToken, err := generateInternalCredential()
	if err != nil {
		return Identity{}, fmt.Errorf("generate control credential: %w", err)
	}
	identity := Identity{
		GenerationID:       uuid.NewString(),
		ControlAuthToken:   controlToken,
		GuestServiceTokens: make(map[string]string),
	}
	for _, service := range services {
		if !service.Credential {
			continue
		}
		token, err := generateInternalCredential()
		if err != nil {
			return Identity{}, fmt.Errorf("generate credential for guest service %q: %w", service.Name, err)
		}
		identity.GuestServiceTokens[service.Name] = token
	}
	return identity, nil
}

func RotateIdentity(services []guest.Service, restoreToken string) (Identity, error) {
	if restoreToken == "" {
		return Identity{}, fmt.Errorf("snapshot control credential is required")
	}
	identity, err := NewIdentity(services)
	if err != nil {
		return Identity{}, err
	}
	identity.RestoreControlAuthToken = restoreToken
	return identity, nil
}

func (s Spec) validateIdentity() error {
	if s.GenerationID == "" {
		return fmt.Errorf("instance generation identity is required")
	}
	if s.ControlAuthToken == "" {
		return fmt.Errorf("instance control credential is required")
	}
	for _, service := range s.GuestServices {
		if service.Credential && s.GuestServiceTokens[service.Name] == "" {
			return fmt.Errorf("credential for guest service %q is required", service.Name)
		}
	}
	return nil
}

func generateInternalCredential() (string, error) {
	raw := make([]byte, internalCredentialBytes)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	return hex.EncodeToString(raw), nil
}

func MachineID(id string) string {
	digest := sha256.Sum256([]byte(id))
	return fmt.Sprintf("%x", digest[:machineIDBytes])
}

func Hostname(id string) string {
	var normalized strings.Builder
	for _, char := range strings.ToLower(id) {
		if (char >= 'a' && char <= 'z') || (char >= '0' && char <= '9') {
			normalized.WriteRune(char)
		}
		if normalized.Len() == hostnameIDLength {
			break
		}
	}
	if normalized.Len() == 0 {
		return fallbackHostname
	}
	return hostnamePrefix + normalized.String()
}

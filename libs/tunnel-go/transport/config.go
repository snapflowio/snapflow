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

package transport

import (
	"crypto/hmac"
	"crypto/sha256"
	"fmt"
	"time"
)

const (
	maxDatagramFrameBytes      = 1_100
	handshakeTimeout           = 5 * time.Second
	maxIdleTimeout             = 45 * time.Second
	keepAlivePeriod            = 10 * time.Second
	initialStreamReceiveWindow = 256 << 10
	maxStreamReceiveWindow     = 2 << 20
	sessionReceiveBudgetBytes  = 192 << 20
	reservedReceiveWindow      = 64 << 20
	connectionReceiveWindow    = sessionReceiveBudgetBytes + reservedReceiveWindow
	serverIncomingStreams      = 1
	clientIncomingStreams      = 4_096
	quicServerKeyScope         = "snapflow-tunnel-quic-server\x00"
	statelessResetKeyPurpose   = "stateless-reset"
	tokenGeneratorKeyPurpose   = "token-generator"
)

type ServerKeys struct {
	StatelessReset [sha256.Size]byte
	TokenGenerator [sha256.Size]byte
}

func DeriveServerKeys(secret []byte) (ServerKeys, error) {
	if len(secret) < sha256.Size {
		return ServerKeys{}, fmt.Errorf(
			"QUIC server secret has %d bytes, expected at least %d",
			len(secret),
			sha256.Size,
		)
	}
	statelessReset, err := deriveServerKey(secret, statelessResetKeyPurpose)
	if err != nil {
		return ServerKeys{}, err
	}
	tokenGenerator, err := deriveServerKey(secret, tokenGeneratorKeyPurpose)
	if err != nil {
		return ServerKeys{}, err
	}
	return ServerKeys{
		StatelessReset: statelessReset,
		TokenGenerator: tokenGenerator,
	}, nil
}

func deriveServerKey(
	secret []byte,
	purpose string,
) ([sha256.Size]byte, error) {
	mac := hmac.New(sha256.New, secret)
	var result [sha256.Size]byte
	if _, err := mac.Write([]byte(quicServerKeyScope)); err != nil {
		return result, fmt.Errorf("hash QUIC server key scope: %w", err)
	}
	if _, err := mac.Write([]byte(purpose)); err != nil {
		return result, fmt.Errorf("hash QUIC server key purpose: %w", err)
	}
	copy(result[:], mac.Sum(nil))
	return result, nil
}

type Config struct {
	MaxIncomingStreams int64
	ServerKeys         *ServerKeys
	ReceiveBudget      *ReceiveBudget
}

func DefaultServerConfig(budget *ReceiveBudget) Config {
	return Config{MaxIncomingStreams: serverIncomingStreams, ReceiveBudget: budget}
}

func DefaultClientConfig(budget *ReceiveBudget) Config {
	return Config{MaxIncomingStreams: clientIncomingStreams, ReceiveBudget: budget}
}

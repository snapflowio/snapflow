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

package protocol

import (
	"fmt"
	"io"
	"net/http"

	"filippo.io/age"
	"github.com/snapflowio/microvm-go/guest"
)

type StreamCipher struct {
	Recipient string `json:"recipient,omitempty"`
	FileKey   []byte `json:"fileKey,omitempty"`
}

type unwrappedFileKey []byte

type plainWriter struct{ io.Writer }

func (key unwrappedFileKey) Unwrap([]*age.Stanza) ([]byte, error) {
	return key, nil
}

func (plainWriter) Close() error {
	return nil
}

func (c StreamCipher) Encrypt(output io.Writer) (io.WriteCloser, error) {
	if c.Recipient == "" {
		return plainWriter{output}, nil
	}
	recipient, err := age.ParseHybridRecipient(c.Recipient)
	if err != nil {
		return nil, Undecodable("The encryption recipient is invalid", err)
	}
	encrypted, err := age.Encrypt(output, recipient)
	if err != nil {
		return nil, fmt.Errorf("encrypt output: %w", err)
	}
	return encrypted, nil
}

func (c StreamCipher) Decrypt(input io.Reader) (io.Reader, error) {
	if len(c.FileKey) == 0 {
		return input, nil
	}
	decrypted, err := age.Decrypt(input, unwrappedFileKey(c.FileKey))
	if err != nil {
		return nil, Undecodable("The input cannot be decrypted", err)
	}
	return decrypted, nil
}

func Undecodable(message string, err error) error {
	return &guest.ControlProblem{Status: http.StatusBadRequest, Code: StreamInvalidCode, Message: message + ": " + err.Error()}
}

const StreamInvalidCode = "STREAM_REQUEST_INVALID"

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

package transfer

import (
	"errors"
	"fmt"
	"time"
)

const (
	bytesPerMiB                = int64(1024 * 1024)
	minimumPartSizeBytes       = 64 * bytesPerMiB
	minimumStreamPartSizeBytes = 16 * bytesPerMiB
	plannedPartCount           = int64(9000)
	maximumPartCount           = int64(10000)
)

var (
	ErrCredentialExpired = errors.New("object upload credential has expired")
	errCredentialMissing = errors.New("object upload target needs a credential")
)

type UploadCredential struct {
	AccessKeyID     string
	SecretAccessKey string
	SessionToken    string
	ExpiresAt       time.Time
}

type UploadTarget struct {
	Endpoint      string
	Region        string
	Bucket        string
	Key           string
	ContentType   string
	Credential    func() UploadCredential
	PartSizeBytes int64
}

func StaticCredential(credential UploadCredential) func() UploadCredential {
	return func() UploadCredential { return credential }
}

func (target UploadTarget) validate(now time.Time) error {
	if target.Bucket == "" || target.Key == "" {
		return errors.New("object upload target needs a bucket and a key")
	}
	if target.Credential == nil {
		return errCredentialMissing
	}
	_, err := target.credential(now)
	return err
}

func (target UploadTarget) credential(now time.Time) (UploadCredential, error) {
	credential := target.Credential()
	if credential.AccessKeyID == "" || credential.SecretAccessKey == "" {
		return UploadCredential{}, errCredentialMissing
	}
	if !now.Before(credential.ExpiresAt) {
		return UploadCredential{}, ErrCredentialExpired
	}
	return credential, nil
}

func (target UploadTarget) partSize(sizeBytes, minimumBytes int64) (int64, error) {
	partSize := target.PartSizeBytes
	if partSize <= 0 {
		partSize = roundUp(max(minimumBytes, ceilDiv(sizeBytes, plannedPartCount)), bytesPerMiB)
	}
	if ceilDiv(sizeBytes, partSize) > maximumPartCount {
		return 0, fmt.Errorf("%d bytes in %d byte parts exceeds %d parts", sizeBytes, partSize, maximumPartCount)
	}
	return partSize, nil
}

func ceilDiv(value, divisor int64) int64 {
	return (value + divisor - 1) / divisor
}

func roundUp(value, multiple int64) int64 {
	return ceilDiv(value, multiple) * multiple
}

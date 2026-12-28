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
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	maxRequestAttempts = 8
)

type Uploader struct {
	policy Policy
	client *http.Client
}

func NewUploader(policy Policy) Uploader {
	return Uploader{policy: policy, client: NewClient()}
}

func (u Uploader) Upload(ctx context.Context, target UploadTarget, path string) (returnErr error) {
	object, err := u.open(target)
	if err != nil {
		return err
	}
	file, err := os.Open(path)
	if err != nil {
		return fmt.Errorf("open upload source: %w", err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, fileio.Close(file, "upload source"))
	}()
	info, err := file.Stat()
	if err != nil {
		return fmt.Errorf("stat upload source: %w", err)
	}
	partSize, err := target.partSize(info.Size(), minimumPartSizeBytes)
	if err != nil {
		return err
	}
	if info.Size() <= partSize {
		return object.put(ctx, io.NewSectionReader(file, 0, info.Size()), info.Size())
	}
	parts := fileParts{object: object, file: file, size: info.Size(), partSize: partSize}
	return object.multipart(ctx, parts.upload)
}

func (u Uploader) open(target UploadTarget) (objectUpload, error) {
	if err := target.validate(time.Now()); err != nil {
		return objectUpload{}, err
	}
	endpoint, err := u.policy.Parse(target.Endpoint)
	if err != nil {
		return objectUpload{}, fmt.Errorf("object upload endpoint: %w", err)
	}
	return objectUpload{client: u.s3Client(target, endpoint.String()), target: target}, nil
}

func (u Uploader) s3Client(target UploadTarget, endpoint string) *s3.Client {
	return s3.New(s3.Options{
		BaseEndpoint:               aws.String(endpoint),
		Region:                     target.Region,
		UsePathStyle:               true,
		Credentials:                aws.CredentialsProviderFunc(target.retrieve),
		HTTPClient:                 u.client,
		RetryMaxAttempts:           maxRequestAttempts,
		RequestChecksumCalculation: aws.RequestChecksumCalculationWhenRequired,
		ResponseChecksumValidation: aws.ResponseChecksumValidationWhenRequired,
	})
}

func (target UploadTarget) retrieve(context.Context) (aws.Credentials, error) {
	credential, err := target.credential(time.Now())
	if err != nil {
		return aws.Credentials{}, err
	}
	return aws.Credentials{
		AccessKeyID:     credential.AccessKeyID,
		SecretAccessKey: credential.SecretAccessKey,
		SessionToken:    credential.SessionToken,
		CanExpire:       true,
		Expires:         credential.ExpiresAt,
	}, nil
}

type objectUpload struct {
	client *s3.Client
	target UploadTarget
}

func (upload objectUpload) put(ctx context.Context, body io.ReadSeeker, sizeBytes int64) error {
	_, err := upload.client.PutObject(ctx, &s3.PutObjectInput{
		Bucket:        aws.String(upload.target.Bucket),
		Key:           aws.String(upload.target.Key),
		ContentType:   optionalString(upload.target.ContentType),
		ContentLength: aws.Int64(sizeBytes),
		Body:          body,
	})
	if err != nil {
		return fmt.Errorf("upload object %s: %w", upload.target.Key, err)
	}
	return nil
}

func optionalString(value string) *string {
	if value == "" {
		return nil
	}
	return aws.String(value)
}

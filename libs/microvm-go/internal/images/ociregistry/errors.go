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

package ociregistry

import (
	"errors"
	"fmt"
	"net/http"

	"github.com/google/go-containerregistry/pkg/name"
	"github.com/google/go-containerregistry/pkg/v1/remote/transport"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
)

const operationQueryRegistry = "query registry"

func classifyManifestError(ref name.Reference, platform imageref.Platform, err error) error {
	var registryErr *transport.Error
	if errors.As(err, &registryErr) {
		code, known := registryErrorCode(registryErr)
		switch {
		case known && code == microvm.CodeImageNotFound:
			return microvm.WithCause(code, "",
				fmt.Sprintf("the image %s was not found for %s; check its name and tag, and add a registry login if it is private", ref, platform), err)
		case known:
			return microvm.WithCause(code, "",
				fmt.Sprintf("the registry refused access to the image %s; check its name and the registry login", ref), err)
		}
	}
	return fmt.Errorf("fetch image manifest for %s on %s: %w", ref, platform, err)
}

func ClassifyRegistryError(err error) error {
	var registryErr *transport.Error
	if !errors.As(err, &registryErr) {
		return err
	}
	code, known := registryErrorCode(registryErr)
	if !known {
		return err
	}
	return microvm.WithCause(code, operationQueryRegistry, err.Error(), err)
}

func registryErrorCode(registryErr *transport.Error) (microvm.Code, bool) {
	for _, diagnostic := range registryErr.Errors {
		if code, known := registryDiagnosticCode(diagnostic.Code); known {
			return code, true
		}
	}
	switch registryErr.StatusCode {
	case http.StatusNotFound:
		return microvm.CodeImageNotFound, true
	case http.StatusUnauthorized, http.StatusForbidden:
		return microvm.CodeRegistryUnauthorized, true
	default:
		return "", false
	}
}

func registryDiagnosticCode(code transport.ErrorCode) (microvm.Code, bool) {
	switch code {
	case transport.ManifestUnknownErrorCode, transport.NameUnknownErrorCode, transport.BlobUnknownErrorCode,
		transport.ManifestBlobUnknownErrorCode:
		return microvm.CodeImageNotFound, true
	case transport.UnauthorizedErrorCode, transport.DeniedErrorCode:
		return microvm.CodeRegistryUnauthorized, true
	default:
		return "", false
	}
}

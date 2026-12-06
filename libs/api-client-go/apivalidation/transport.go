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

package apivalidation

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"

	"github.com/getkin/kin-openapi/openapi3"
	"github.com/getkin/kin-openapi/openapi3filter"
	"github.com/getkin/kin-openapi/routers"
	"github.com/getkin/kin-openapi/routers/gorillamux"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	pointerSeparator = "/"
	uriFormat        = "uri"
)

var errRelativeURI = errors.New("must be an absolute URI with a host")

type Transport struct {
	base    http.RoundTripper
	router  routers.Router
	options *openapi3filter.Options
}

func NewTransport(base http.RoundTripper, serverURL string) (*Transport, error) {
	document, err := apiclient.GetSpec()
	if err != nil {
		return nil, fmt.Errorf("load the embedded API contract: %w", err)
	}
	document.Servers = openapi3.Servers{{URL: serverURL}}
	tolerateUnknownProperties(document)
	router, err := gorillamux.NewRouter(document)
	if err != nil {
		return nil, fmt.Errorf("route the embedded API contract: %w", err)
	}
	options := &openapi3filter.Options{
		MultiError: true,
		SchemaValidationOptions: []openapi3.SchemaValidationOption{
			openapi3.WithStringFormatValidator(uriFormat, openapi3.NewCallbackValidator(absoluteURI)),
		},
	}
	options.WithCustomSchemaErrorFunc(schemaErrorMessage)
	return &Transport{base: base, router: router, options: options}, nil
}

func absoluteURI(value string) error {
	parsed, err := url.Parse(value)
	if err != nil {
		return err
	}
	if !parsed.IsAbs() || parsed.Host == "" {
		return errRelativeURI
	}
	return nil
}

func schemaErrorMessage(err *openapi3.SchemaError) string {
	return fmt.Sprintf("%s %s", strings.Join(err.JSONPointer(), pointerSeparator), err.Reason)
}

func (transport *Transport) RoundTrip(request *http.Request) (*http.Response, error) {
	response, err := transport.base.RoundTrip(request)
	if err != nil {
		return nil, err
	}
	route, pathParameters, err := transport.router.FindRoute(request)
	if errors.Is(err, routers.ErrPathNotFound) || errors.Is(err, routers.ErrMethodNotAllowed) {
		return response, nil
	}
	if err != nil {
		return nil, errors.Join(fmt.Errorf("route %s %s in the API contract: %w", request.Method, request.URL.Path, err), response.Body.Close())
	}
	body, err := io.ReadAll(response.Body)
	if err = errors.Join(err, response.Body.Close()); err != nil {
		return nil, fmt.Errorf("read the API response to %s %s: %w", request.Method, request.URL.Path, err)
	}
	response.Body = io.NopCloser(bytes.NewReader(body))
	input := &openapi3filter.ResponseValidationInput{
		RequestValidationInput: &openapi3filter.RequestValidationInput{
			Request: request, PathParams: pathParameters, Route: route, Options: transport.options,
		},
		Status:  response.StatusCode,
		Header:  response.Header,
		Options: transport.options,
	}
	input.SetBodyBytes(body)
	if err := openapi3filter.ValidateResponse(request.Context(), input); err != nil {
		return nil, fmt.Errorf("the API response to %s %s breaks the contract: %w", request.Method, request.URL.Path, err)
	}
	return response, nil
}

func tolerateUnknownProperties(document *openapi3.T) {
	visited := make(map[*openapi3.Schema]bool)
	for _, schema := range document.Components.Schemas {
		tolerate(schema, visited)
	}
}

func tolerate(reference *openapi3.SchemaRef, visited map[*openapi3.Schema]bool) {
	if reference == nil || reference.Value == nil || visited[reference.Value] {
		return
	}
	schema := reference.Value
	visited[schema] = true
	schema.AdditionalProperties.Has = nil
	for _, property := range schema.Properties {
		tolerate(property, visited)
	}
	for _, group := range []openapi3.SchemaRefs{schema.AllOf, schema.AnyOf, schema.OneOf} {
		for _, member := range group {
			tolerate(member, visited)
		}
	}
	tolerate(schema.Items, visited)
	tolerate(schema.AdditionalProperties.Schema, visited)
}

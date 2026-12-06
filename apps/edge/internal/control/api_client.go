// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package control

import (
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/snapflowio/common-go/pkg/useragent"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/snapflow/libs/api-client-go/apivalidation"
)

const (
	maximumAPIResponseBytes        = 64 << 20
	conditionalControlReadWait     = 25 * time.Second
	conditionalReadRequestOverhead = 5 * time.Second
	apiRequestTimeout              = conditionalControlReadWait + conditionalReadRequestOverhead
	userAgentProduct               = "snapflow-edge"
	urlPathSeparator               = "/"
)

type Config struct {
	APIURL           string
	EnrollmentSecret string
}

type roundTripperFunc func(*http.Request) (*http.Response, error)

func (roundTrip roundTripperFunc) RoundTrip(request *http.Request) (*http.Response, error) {
	return roundTrip(request)
}

func boundedResponses(request *http.Request) (*http.Response, error) {
	response, err := http.DefaultTransport.RoundTrip(request)
	if err != nil {
		return nil, err
	}
	response.Body = http.MaxBytesReader(nil, response.Body, maximumAPIResponseBytes)
	return response, nil
}

func NewAPIClient(apiURL, version string) (*apiclient.ClientWithResponses, error) {
	if strings.TrimSpace(apiURL) == "" {
		return nil, errors.New("edge API URL is required")
	}
	serverURL := strings.TrimRight(apiURL, urlPathSeparator)
	validated, err := apivalidation.NewTransport(roundTripperFunc(boundedResponses), serverURL)
	if err != nil {
		return nil, fmt.Errorf("create the edge API client: %w", err)
	}
	return apiclient.NewClientWithResponses(
		serverURL,
		apiclient.WithHTTPClient(&http.Client{
			Transport: validated,
			Timeout:   apiRequestTimeout,
			CheckRedirect: func(*http.Request, []*http.Request) error {
				return http.ErrUseLastResponse
			},
		}),
		apiclient.WithRequestEditorFn(useragent.RequestEditor(userAgentProduct, version)),
	)
}

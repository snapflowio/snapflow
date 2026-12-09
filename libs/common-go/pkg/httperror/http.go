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

package httperror

import (
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"time"
)

// @Description	Error response
// @Schema			ErrorResponse
type Response struct {
	StatusCode int       `json:"statusCode" example:"400" binding:"required"`
	Message    string    `json:"message" example:"Bad request" binding:"required"`
	Code       string    `json:"code,omitempty" example:"BAD_REQUEST"`
	Timestamp  time.Time `json:"timestamp" example:"2023-01-01T12:00:00Z" binding:"required"`
	Path       string    `json:"path" example:"/api/resource" binding:"required"`
	Method     string    `json:"method,omitempty" example:"GET"`
} //	@name	ErrorResponse

const (
	codeNotFound            = "NOT_FOUND"
	codeUnauthorized        = "UNAUTHORIZED"
	codeInvalidRequestBody  = "INVALID_REQUEST_BODY"
	codeConflict            = "CONFLICT"
	codeBadRequest          = "BAD_REQUEST"
	codeForbidden           = "FORBIDDEN"
	codeRequestTimeout      = "REQUEST_TIMEOUT"
	codeGone                = "GONE"
	codeInternalServerError = "INTERNAL_SERVER_ERROR"
	userLookupMatchGroups   = 2
)

var userLookupPattern = regexp.MustCompile(`(unable to find user [^:]+)`)

type Error struct {
	StatusCode int
	Message    string
	Code       string
	Cause      error
}

func (e *Error) Error() string {
	return e.Message
}

func (e *Error) Unwrap() error {
	return e.Cause
}

func New(statusCode int, message, code string) error {
	return &Error{StatusCode: statusCode, Message: message, Code: code}
}

func NewNotFound(err error) error {
	return newError(http.StatusNotFound, codeNotFound, "not found", err)
}

func NewInvalidBody(err error) error {
	return newError(http.StatusBadRequest, codeInvalidRequestBody, "invalid body request", err)
}

func NewUnauthorized(err error) error {
	return newError(http.StatusUnauthorized, codeUnauthorized, "unauthorized", err)
}

func NewConflict(err error) error {
	return newError(http.StatusConflict, codeConflict, "conflict", err)
}

func NewBadRequest(err error) error {
	badRequest := newError(http.StatusBadRequest, codeBadRequest, "bad request", err)
	badRequest.Message = userLookupMessage(badRequest.Message)
	return badRequest
}

func NewForbidden(err error) error {
	return newError(http.StatusForbidden, codeForbidden, "forbidden", err)
}

func NewRequestTimeout(err error) error {
	return newError(http.StatusRequestTimeout, codeRequestTimeout, "request timeout", err)
}

func NewGone(err error) error {
	return newError(http.StatusGone, codeGone, "gone", err)
}

func NewInternal(err error) error {
	return newError(http.StatusInternalServerError, codeInternalServerError, "internal server error", err)
}

func IsNotFound(err error) bool {
	return hasStatus(err, http.StatusNotFound)
}

func IsRequestTimeout(err error) bool {
	return hasStatus(err, http.StatusRequestTimeout)
}

func newError(statusCode int, code, prefix string, err error) *Error {
	return &Error{
		StatusCode: statusCode,
		Message:    fmt.Sprintf("%s: %s", prefix, err.Error()),
		Code:       code,
		Cause:      err,
	}
}

func hasStatus(err error, statusCode int) bool {
	var httpErr *Error
	return errors.As(err, &httpErr) && httpErr.StatusCode == statusCode
}

func userLookupMessage(message string) string {
	matches := userLookupPattern.FindStringSubmatch(message)
	if len(matches) < userLookupMatchGroups {
		return message
	}
	return fmt.Sprintf("bad request: %s", matches[1])
}

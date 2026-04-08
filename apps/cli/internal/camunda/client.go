package camunda

import (
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"
)

type Client struct {
	baseURL    string
	username   string
	password   string
	httpClient *http.Client
}

func NewClient(baseURL, username, password string) (*Client, error) {
	if baseURL == "" || username == "" || password == "" {
		return nil, fmt.Errorf("baseURL, username, and password must be provided")
	}

	return &Client{
		baseURL:    baseURL,
		username:   username,
		password:   password,
		httpClient: &http.Client{Timeout: time.Second * 10},
	}, nil
}

func (c *Client) makeGetRequest(endpoint string, withAuth bool) (*http.Response, error) {
	target, err := url.JoinPath(c.baseURL, endpoint)

	if err != nil {
		return nil, fmt.Errorf("failed to construct URL: %w", err)
	}

	req, err := http.NewRequest("GET", target, nil)
	if err != nil {
		return nil, fmt.Errorf("failed to create request: %w", err)
	}

	if withAuth {
		req.SetBasicAuth(c.username, c.password)
	}
	return c.httpClient.Do(req)
}

func (c *Client) makePostRequest(endpoint string, body io.Reader, contentType string) (*http.Response, error) {
	target, err := url.JoinPath(c.baseURL, endpoint)

	if err != nil {
		return nil, fmt.Errorf("failed to construct URL: %w", err)
	}

	req, err := http.NewRequest("POST", target, body)
	if err != nil {
		return nil, fmt.Errorf("failed to create request: %w", err)
	}

	req.Header.Set("Content-Type", contentType)
	req.SetBasicAuth(c.username, c.password)
	return c.httpClient.Do(req)
}

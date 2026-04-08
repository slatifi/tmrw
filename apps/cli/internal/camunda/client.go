package camunda

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"
)

type NotFoundError struct{}

func (e NotFoundError) Error() string {
	return "resource not found"
}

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

func (c *Client) sendMessage(messageName, correlationKey string) error {
	type body struct {
		MessageName    string `json:"name"`
		CorrelationKey string `json:"correlationKey"`
	}

	var b bytes.Buffer
	json.NewEncoder(&b).Encode(body{
		MessageName:    messageName,
		CorrelationKey: correlationKey,
	})

	resp, err := c.makePostRequest("/v2/messages/correlation", &b, "application/json")

	if err != nil {
		return fmt.Errorf("failed to send message: %w", err)
	} else if !isSuccessCode(resp.StatusCode) {
		if resp.StatusCode == http.StatusNotFound {
			return NotFoundError{}
		}
		return fmt.Errorf("camunda cluster returned non-success status code when sending message: %d", resp.StatusCode)
	}

	defer resp.Body.Close()

	return nil
}

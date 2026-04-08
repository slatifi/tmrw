package camunda

func isSuccessCode(statusCode int) bool {
	return statusCode >= 200 && statusCode < 300
}

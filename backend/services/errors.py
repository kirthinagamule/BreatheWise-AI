"""Service-level exceptions mapped to clean HTTP errors by the routes."""


class ServiceError(Exception):
    status_code = 500
    code = "service_error"

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class NotConfiguredError(ServiceError):
    status_code = 503
    code = "not_configured"


class NotFoundError(ServiceError):
    status_code = 404
    code = "not_found"


class UpstreamError(ServiceError):
    status_code = 502
    code = "upstream_error"


class RateLimitedError(ServiceError):
    status_code = 429
    code = "rate_limited"

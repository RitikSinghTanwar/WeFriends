package com.nearmefriends.api.common;

import org.springframework.http.HttpStatus;

public final class ApiExceptions {

    private ApiExceptions() {
    }

    public abstract static class DomainException extends RuntimeException {
        private final HttpStatus status;
        private final String title;

        protected DomainException(HttpStatus status, String title, String message) {
            super(message);
            this.status = status;
            this.title = title;
        }

        public HttpStatus getStatus() {
            return status;
        }

        public String getTitle() {
            return title;
        }
    }

    public static class BadRequestException extends DomainException {
        public BadRequestException(String message) {
            super(HttpStatus.BAD_REQUEST, "Bad Request", message);
        }
    }

    public static class UnauthorizedException extends DomainException {
        public UnauthorizedException(String message) {
            super(HttpStatus.UNAUTHORIZED, "Unauthorized", message);
        }
    }

    public static class ForbiddenException extends DomainException {
        public ForbiddenException(String message) {
            super(HttpStatus.FORBIDDEN, "Forbidden", message);
        }
    }

    public static class NotFoundException extends DomainException {
        public NotFoundException(String message) {
            super(HttpStatus.NOT_FOUND, "Not Found", message);
        }
    }

    public static class ConflictException extends DomainException {
        public ConflictException(String message) {
            super(HttpStatus.CONFLICT, "Conflict", message);
        }
    }

    public static class RateLimitExceededException extends DomainException {
        public RateLimitExceededException(String message) {
            super(HttpStatus.TOO_MANY_REQUESTS, "Too Many Requests", message);
        }
    }
}


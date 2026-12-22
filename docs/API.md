# AQARIVO API

The backend API is served under `http://localhost:<PORT>/api/v1`. The backend
port is configured through the `PORT` environment variable.

## Available endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1` | Lists the implemented endpoints |
| `GET` | `/api/v1/health` | Checks API and database availability |
| `POST` | `/api/v1/auth/register` | Registers a user |
| `POST` | `/api/v1/auth/login` | Logs in a user |
| `POST` | `/api/v1/auth/logout` | Logs out the current user |

Use the method and full path shown above in Postman. For example, request
`GET http://localhost:5000/api/v1` to see the endpoint list. A `404 Route not
found` response means the requested method/path is not currently implemented.

## Authentication and CSRF

After a successful login, the backend sets an HttpOnly `accessToken` cookie and
a JavaScript-readable `csrfToken` cookie. Keep the same host for login and
logout (for example, use `localhost` for both).

For `POST /api/v1/auth/logout`, send both cookies and add this header with the
exact value of the `csrfToken` cookie:

```http
X-CSRF-Token: <csrfToken cookie value>
```

Postman stores cookies but does not automatically copy the CSRF cookie into
this header. In a browser client, include credentials with requests and set
`X-CSRF-Token` from the readable `csrfToken` cookie on state-changing requests.

In development, `CSRF_TOKEN_MISSING` responses include boolean
`diagnostics` fields for whether each required cookie/header was absent. These
fields never contain token values and are omitted in production.

If startup reports that the port is already in use, stop the existing backend
process before starting another one, or configure `PORT` to a free port and use
that port in Postman.
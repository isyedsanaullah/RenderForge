# RenderForge Cross-Service Request Signing Specification (`v1`)

All server-to-server requests from **RenderForge Panel API (`apps/api`)** to product internal endpoints (`KAP-Software` `/internal/panel/*`, `PrintQ` `/internal/panel/*`) are signed with **HMAC-SHA256** using a shared secret per product (`PRODUCT_KAP_SECRET`, `PRODUCT_PRINTQ_SECRET`).

---

## 1. Required HTTP Headers

| Header | Description | Example |
|---|---|---|
| `X-RF-Timestamp` | Unix epoch **seconds** (integer string) | `1765560000` |
| `X-RF-Request-Id` | Unique UUID per request | `0193f1a0-0001-7000-8000-000000000001` |
| `X-RF-Actor` | Caller identity (`admin` or `system`) | `admin` |
| `X-RF-Signature` | Lowercase 64-char hex HMAC-SHA256 digest | `b807f322...` |

---

## 2. Canonical String Format

Join the following 6 fields with `\n` (ASCII LF, `0x0a`), **no trailing newline**:

```text
canonical = timestamp + "\n" + requestId + "\n" + actor + "\n" + METHOD + "\n" + pathWithQuery + "\n" + sha256Hex(rawBody)
```

Where:
- `timestamp`: exact string value of `X-RF-Timestamp`
- `requestId`: exact string value of `X-RF-Request-Id`
- `actor`: exact string value of `X-RF-Actor`
- `METHOD`: uppercase HTTP method (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`)
- `pathWithQuery`: URL pathname + raw query string exactly as transmitted (`?` included when query exists, e.g. `/internal/panel/shops?status=active` or `/internal/panel/shops`)
- `sha256Hex(rawBody)`: lowercase hex SHA-256 of the raw UTF-8 request body bytes. For requests without a body (`GET`, empty body), `rawBody = ""` and:
  `sha256Hex("") = e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`

Compute:

```text
signature = hex(HMAC-SHA256(key = secret_utf8, data = canonical_utf8))
```

---

## 3. Verification Rules (Product Receivers)

1. Reject if any of the 4 headers is missing (`401`).
2. Parse `X-RF-Timestamp` as integer Unix seconds; reject if `|nowSec - timestamp| > 60` seconds (`401`).
3. Recompute expected HMAC-SHA256 digest over the canonical string built from the incoming request's raw body bytes (`express.raw(...)` / raw buffer before JSON parsing).
4. Compare `Buffer.from(receivedHex.toLowerCase(), 'hex')` and `Buffer.from(expectedHex, 'hex')` with `crypto.timingSafeEqual` (checking equal byte length `32`).

---

## 4. Shared Test Vectors

Generated directly by `apps/api/src/lib/sign.ts`. KAP and PrintQ tests **must** verify against these exact bytes.

- **Shared Secret (test-only):** `rf-test-vector-secret-do-not-use-in-prod-32b`

### Vector 1 — `GET` with empty body

- **Method:** `GET`
- **Path with query:** `/internal/panel/shops?status=active`
- **Timestamp:** `1765560000`
- **Request ID:** `0193f1a0-0001-7000-8000-000000000001`
- **Actor:** `admin`
- **Raw body:** `""` (empty)
- **Body SHA-256:** `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`
- **Canonical String (`\n`-separated):**
  ```text
  1765560000
  0193f1a0-0001-7000-8000-000000000001
  admin
  GET
  /internal/panel/shops?status=active
  e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
  ```
- **Expected `X-RF-Signature`:**
  `b807f322206a7d633963c2801fa488b06a8abc9f482fa2a49637e18ab31fad73`

### Vector 2 — `POST` with JSON body

- **Method:** `POST`
- **Path with query:** `/internal/panel/shops`
- **Timestamp:** `1765560000`
- **Request ID:** `0193f1a0-0002-7000-8000-000000000002`
- **Actor:** `admin`
- **Raw body:** `{"slug":"al-noor","name":"Al-Noor Hardware","status":"active"}`
- **Body SHA-256:** `34995143f63583f9d0292066d5b68b0b78644241e596b01b28982047f7653f4e`
- **Canonical String (`\n`-separated):**
  ```text
  1765560000
  0193f1a0-0002-7000-8000-000000000002
  admin
  POST
  /internal/panel/shops
  34995143f63583f9d0292066d5b68b0b78644241e596b01b28982047f7653f4e
  ```
- **Expected `X-RF-Signature`:**
  `636a28acc10f15de3d76fed3feff44a3e57c4f6ba3bc0f2fd031d4a1c1613a48`

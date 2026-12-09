import { providerLabel } from "./providers";

/**
 * Translate storage SDK / API errors into messages an organizer can act on.
 * Never include credentials, signed URLs or raw request details in these messages.
 *
 * @param {any} error
 * @param {string} providerId
 * @returns {{ code: string, message: string }}
 */
export function describeStorageError(error, providerId) {
  const label = providerLabel(providerId);
  const code = error?.name || error?.Code || error?.code || "";
  const status = Number(error?.$metadata?.httpStatusCode || error?.status || error?.statusCode || 0) || undefined;
  const message = String(error?.message || "");
  // fetch() failures arrive as TypeError("fetch failed") with the socket error as `cause`;
  // supabase-js wraps those again in `originalError`.
  const causeCode = error?.cause?.code || error?.originalError?.cause?.code || "";

  if (["ENOTFOUND", "EAI_AGAIN"].includes(code) || ["ENOTFOUND", "EAI_AGAIN"].includes(causeCode) || /getaddrinfo/i.test(message)) {
    return {
      code: "ENDPOINT_NOT_FOUND",
      message:
        providerId === "supabase"
          ? "Could not reach this Supabase project. Check the Project URL."
          : `Could not reach ${label} at this endpoint. Check the endpoint (and account ID or region).`,
    };
  }
  if (code === "TimeoutError" || ["ETIMEDOUT", "ECONNRESET", "UND_ERR_CONNECT_TIMEOUT"].includes(code || causeCode)) {
    return { code: "TIMEOUT", message: `${label} did not respond in time. Please try again.` };
  }

  // Supabase Storage API errors
  if (providerId === "supabase") {
    if (/bucket not found/i.test(message) || (status === 404 && /bucket/i.test(message))) {
      return { code: "BUCKET_NOT_FOUND", message: "Bucket not found in this Supabase project. Check its exact name (it's case-sensitive)." };
    }
    if (/jws|jwt|signature|invalid api key|unauthorized|invalid key/i.test(message) || status === 401) {
      return { code: "INVALID_SECRET", message: "Supabase rejected this key. Use a secret key (or the service_role key) from this project." };
    }
    if (status === 403 || /row-level security|not allowed|permission/i.test(message)) {
      return { code: "ACCESS_DENIED", message: "Access denied. The key must be a secret/service_role key, which bypasses Storage policies." };
    }
    if (/payload too large|maximum allowed size/i.test(message) || status === 413) {
      return { code: "TOO_LARGE", message: "The bucket's file size limit is too small. Raise it in the bucket settings." };
    }
    if (/mime type/i.test(message)) {
      return {
        code: "MIME_REJECTED",
        message: "The bucket restricts file types. Clear “Allowed MIME types” in the bucket settings, or include images and videos.",
      };
    }
    return { code: "UNKNOWN", message: "Could not connect to Supabase Storage. Verify the Project URL, bucket and key." };
  }

  // S3-compatible errors (R2, S3, B2)
  if (code === "InvalidAccessKeyId" || (code === "InvalidArgument" && /access key/i.test(message))) {
    return { code: "INVALID_ACCESS_KEY", message: `The Access Key ID was not recognized by ${label}.` };
  }
  if (code === "SignatureDoesNotMatch") {
    return { code: "INVALID_SECRET", message: "The Secret Access Key does not match the Access Key ID." };
  }
  if (code === "AuthorizationHeaderMalformed" || code === "PermanentRedirect" || code === "IllegalLocationConstraintException" || status === 301) {
    return { code: "WRONG_REGION", message: "This bucket is in a different region. Check the region and endpoint." };
  }
  if (code === "NoSuchBucket" || (status === 404 && !code) || code === "NotFound") {
    return { code: "BUCKET_NOT_FOUND", message: "Bucket not found. Check the bucket name and that it exists at this endpoint." };
  }
  if (code === "AccessDenied" || code === "Forbidden" || status === 403) {
    const hint =
      providerId === "cloudflare_r2"
        ? "Make sure the API token has “Object Read & Write” permission for this bucket."
        : providerId === "backblaze_b2"
          ? "Make sure the application key can read, write and delete files in this bucket."
          : "Make sure the IAM policy allows s3:ListBucket, s3:GetObject, s3:PutObject and s3:DeleteObject on this bucket.";
    return { code: "ACCESS_DENIED", message: `Access denied. ${hint}` };
  }
  if (code === "Unauthorized" || status === 401) {
    return { code: "UNAUTHORIZED", message: `${label} rejected these credentials. Generate new keys and try again.` };
  }
  return { code: "UNKNOWN", message: `Could not connect to ${label}. Verify every value and try again.` };
}

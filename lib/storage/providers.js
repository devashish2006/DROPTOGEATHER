/**
 * Storage provider catalogue and input normalization.
 *
 * Pure JavaScript with no Node or server imports: it is shared by the browser
 * (Storage settings form) and the server (validation before any network call).
 *
 * Endpoints are restricted to each provider's official hostnames. The server
 * makes requests to the endpoint an organizer enters, so an open-ended URL
 * would allow server-side request forgery against internal hosts.
 */

export const PROVIDER_IDS = ["supabase", "cloudflare_r2", "amazon_s3", "backblaze_b2"];

/**
 * @typedef {{
 *   id: string, label: string, shortLabel: string, protocol: "s3" | "supabase",
 *   tagline: string, fields: string[], docsUrl: string, corsMode: "json" | "b2" | "none",
 * }} ProviderInfo
 */

/** @type {Record<string, ProviderInfo>} */
export const PROVIDERS = {
  supabase: {
    id: "supabase",
    label: "Supabase Storage",
    shortLabel: "Supabase",
    protocol: "supabase",
    tagline: "Use a private bucket in your own Supabase project.",
    fields: ["endpoint", "bucketName", "secretAccessKey"],
    docsUrl: "https://supabase.com/docs/guides/storage",
    corsMode: "none",
  },
  cloudflare_r2: {
    id: "cloudflare_r2",
    label: "Cloudflare R2",
    shortLabel: "R2",
    protocol: "s3",
    tagline: "S3-compatible, with no egress fees and 10 GB free.",
    fields: ["endpoint", "region", "bucketName", "accessKeyId", "secretAccessKey"],
    docsUrl: "https://developers.cloudflare.com/r2/api/tokens/",
    corsMode: "json",
  },
  amazon_s3: {
    id: "amazon_s3",
    label: "Amazon S3",
    shortLabel: "S3",
    protocol: "s3",
    tagline: "The original object store, available in every AWS region.",
    fields: ["region", "endpoint", "bucketName", "accessKeyId", "secretAccessKey"],
    docsUrl: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/create-bucket-overview.html",
    corsMode: "json",
  },
  backblaze_b2: {
    id: "backblaze_b2",
    label: "Backblaze B2",
    shortLabel: "B2",
    protocol: "s3",
    tagline: "Low-cost storage through B2's S3-compatible API.",
    fields: ["endpoint", "region", "bucketName", "accessKeyId", "secretAccessKey"],
    docsUrl: "https://www.backblaze.com/docs/cloud-storage-s3-compatible-api",
    corsMode: "b2",
  },
};

/** Provider-specific labels, placeholders and hints for each form field. */
export const FIELD_COPY = {
  supabase: {
    endpoint: { label: "Project URL", placeholder: "https://abcdefghijklmnopqrst.supabase.co", hint: "Project Settings → Data API → Project URL." },
    bucketName: { label: "Bucket name", placeholder: "event-uploads" },
    secretAccessKey: {
      label: "Secret key (service_role)",
      placeholder: "sb_secret_… or eyJhbGciOi…",
      hint: "Project Settings → API Keys → a secret key, or the legacy service_role key. Never the anon/publishable key.",
    },
  },
  cloudflare_r2: {
    endpoint: {
      label: "S3 API endpoint",
      placeholder: "https://<ACCOUNT_ID>.r2.cloudflarestorage.com",
      hint: "Shown on your bucket's settings page. You can also paste just the 32-character Account ID.",
    },
    region: { label: "Region", placeholder: "auto", hint: "R2 always uses “auto”." },
    bucketName: { label: "Bucket name", placeholder: "my-event-photos" },
    accessKeyId: { label: "Access Key ID", placeholder: "" },
    secretAccessKey: { label: "Secret Access Key", placeholder: "" },
  },
  amazon_s3: {
    region: { label: "Region", placeholder: "us-east-1", hint: "The AWS region your bucket was created in." },
    endpoint: {
      label: "Endpoint URL",
      placeholder: "https://s3.<region>.amazonaws.com",
      hint: "Optional. Leave blank to use the standard regional endpoint.",
    },
    bucketName: { label: "Bucket name", placeholder: "my-event-photos" },
    accessKeyId: { label: "Access Key ID", placeholder: "AKIA…" },
    secretAccessKey: { label: "Secret Access Key", placeholder: "" },
  },
  backblaze_b2: {
    endpoint: {
      label: "S3 endpoint",
      placeholder: "https://s3.us-west-004.backblazeb2.com",
      hint: "Shown as “Endpoint” on the Buckets page.",
    },
    region: { label: "Region", placeholder: "us-west-004", hint: "Optional. Read from the endpoint if left blank." },
    bucketName: { label: "Bucket name", placeholder: "my-event-photos" },
    accessKeyId: { label: "Application Key ID (keyID)", placeholder: "" },
    secretAccessKey: { label: "Application Key", placeholder: "" },
  },
};

export function getProvider(id) {
  return PROVIDERS[id] || null;
}

export function providerLabel(id) {
  return PROVIDERS[id]?.label || "Storage";
}

// ---------------------------------------------------------------------------
// Validation rules
// ---------------------------------------------------------------------------

const R2_HOST = /^([a-f0-9]{32})\.(?:(eu|fedramp)\.)?r2\.cloudflarestorage\.com$/;
const S3_HOST = /^s3(?:\.dualstack)?\.([a-z0-9-]+)\.amazonaws\.com(?:\.cn)?$/;
const B2_HOST = /^s3\.([a-z]{2}-[a-z]+-\d{3})\.backblazeb2\.com$/;
const SUPABASE_HOST = /^([a-z0-9]{16,32})\.supabase\.co$/;

const AWS_REGION = /^[a-z]{2}(?:-[a-z]+)+-\d{1,2}$/;
const B2_REGION = /^[a-z]{2}-[a-z]+-\d{3}$/;

const BUCKET_RULES = {
  cloudflare_r2: {
    re: /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/,
    message: "R2 bucket names are 3-63 lowercase letters, numbers and hyphens",
    lower: true,
  },
  amazon_s3: {
    re: /^(?!.*\.\.)[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/,
    message: "S3 bucket names are 3-63 lowercase letters, numbers, dots and hyphens",
    lower: true,
  },
  backblaze_b2: {
    re: /^[A-Za-z0-9-]{6,50}$/,
    message: "B2 bucket names are 6-50 letters, numbers and hyphens",
    lower: false,
  },
  supabase: {
    re: /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/,
    message: "Use the bucket's exact name (letters, numbers, dots, hyphens, underscores)",
    lower: false,
  },
};

/**
 * Parse an https URL typed by a person and return its lowercase hostname.
 * Paths are ignored (people often paste ".../storage/v1/s3" or a bucket URL).
 * Returns null for anything that isn't a plain https origin.
 */
export function parseEndpointHost(raw) {
  let value = String(raw || "").trim();
  if (!value) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) value = `https://${value}`;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  if (url.port && url.port !== "443") return null;
  return url.hostname.toLowerCase();
}

function decodeJwtPayload(token) {
  const parts = String(token).split(".");
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

/** Reject keys that would give the wrong (or a public) level of access to a Supabase project. */
function checkSupabaseKey(key, projectRef) {
  if (key.startsWith("sb_publishable_")) {
    return "That's the publishable key. Use a secret key (sb_secret_…) or the service_role key.";
  }
  if (key.startsWith("sb_secret_")) return null;
  const payload = decodeJwtPayload(key);
  if (!payload) return "This doesn't look like a Supabase secret key.";
  if (payload.role !== "service_role") {
    return "That's the anon key. Use the service_role key (or a secret key) so DropTogether can sign uploads.";
  }
  if (projectRef && payload.ref && payload.ref !== projectRef) {
    return "This key belongs to a different Supabase project than the Project URL.";
  }
  return null;
}

/**
 * Validate and normalize a storage connection form.
 *
 * @param {object} input raw values: provider, name, endpoint, region, bucketName, accessKeyId, secretAccessKey
 * @param {{ requireSecret?: boolean }} [options]
 * @returns {{ value: object, errors: Record<string, string> }}
 *   value: { provider, name, endpoint, region, bucketName, accessKeyId, secretAccessKey }
 */
export function normalizeConnectionInput(input, { requireSecret = true } = {}) {
  const errors = {};
  const provider = String(input?.provider || "");
  const info = PROVIDERS[provider];
  if (!info) {
    return { value: null, errors: { provider: "Choose a storage provider" } };
  }

  const str = (v) => (typeof v === "string" ? v.trim() : "");
  const name = str(input.name) || info.label;
  if (name.length > 60) errors.name = "Keep the name under 60 characters";

  let endpoint = null;
  let region = null;
  const rawEndpoint = str(input.endpoint);
  const rawRegion = str(input.region).toLowerCase();

  if (provider === "cloudflare_r2") {
    region = "auto";
    if (/^[a-f0-9]{32}$/i.test(rawEndpoint)) {
      endpoint = `https://${rawEndpoint.toLowerCase()}.r2.cloudflarestorage.com`;
    } else {
      const host = parseEndpointHost(rawEndpoint);
      if (!rawEndpoint) errors.endpoint = "Enter the S3 API endpoint or your Account ID";
      else if (!host || !R2_HOST.test(host)) {
        errors.endpoint = "Use https://<ACCOUNT_ID>.r2.cloudflarestorage.com (32-character Account ID)";
      } else endpoint = `https://${host}`;
    }
  } else if (provider === "amazon_s3") {
    if (!rawRegion) errors.region = "Enter the bucket's AWS region, e.g. us-east-1";
    else if (!AWS_REGION.test(rawRegion)) errors.region = "Regions look like us-east-1 or ap-south-1";
    else region = rawRegion;

    if (rawEndpoint) {
      const host = parseEndpointHost(rawEndpoint);
      const match = host && host.match(S3_HOST);
      if (!match) errors.endpoint = "Use an AWS endpoint like https://s3.us-east-1.amazonaws.com, or leave it blank";
      else if (region && match[1] !== region) errors.endpoint = `This endpoint is for ${match[1]}, but the region is ${region}`;
      else endpoint = `https://${host}`;
    } else if (region) {
      endpoint = `https://s3.${region}.amazonaws.com`;
    }
  } else if (provider === "backblaze_b2") {
    if (rawRegion && !B2_REGION.test(rawRegion)) errors.region = "B2 regions look like us-west-004";
    if (rawEndpoint) {
      const host = parseEndpointHost(rawEndpoint);
      const match = host && host.match(B2_HOST);
      if (!match) errors.endpoint = "Use the bucket's endpoint, e.g. https://s3.us-west-004.backblazeb2.com";
      else if (rawRegion && match[1] !== rawRegion) errors.region = `The endpoint is in ${match[1]}`;
      else {
        endpoint = `https://${host}`;
        region = match[1];
      }
    } else if (rawRegion && B2_REGION.test(rawRegion)) {
      region = rawRegion;
      endpoint = `https://s3.${region}.backblazeb2.com`;
    } else if (!rawRegion) {
      errors.endpoint = "Enter the S3 endpoint shown on your B2 Buckets page";
    }
  } else if (provider === "supabase") {
    const host = parseEndpointHost(rawEndpoint);
    if (!rawEndpoint) errors.endpoint = "Enter your Supabase Project URL";
    else if (!host || !SUPABASE_HOST.test(host)) errors.endpoint = "Use your project URL, e.g. https://abcdefghijklmnopqrst.supabase.co";
    else if (isPlatformSupabaseHost(host)) errors.endpoint = PLATFORM_PROJECT_MESSAGE;
    else endpoint = `https://${host}`;
  }

  const rule = BUCKET_RULES[provider];
  let bucketName = str(input.bucketName);
  if (rule.lower) bucketName = bucketName.toLowerCase();
  if (!bucketName) errors.bucketName = "Enter the bucket name";
  else if (!rule.re.test(bucketName)) errors.bucketName = rule.message;

  let accessKeyId = null;
  if (info.protocol === "s3") {
    accessKeyId = str(input.accessKeyId);
    if (!accessKeyId) errors.accessKeyId = "Enter the Access Key ID";
    else if (!/^[A-Za-z0-9]{12,128}$/.test(accessKeyId)) errors.accessKeyId = "Access Key IDs are 12-128 letters and numbers";
  }

  const secretAccessKey = str(input.secretAccessKey);
  if (secretAccessKey.length > 2048) errors.secretAccessKey = "This key looks too long";
  else if (!secretAccessKey && requireSecret) {
    errors.secretAccessKey = provider === "supabase" ? "Enter the secret key" : "Enter the Secret Access Key";
  } else if (secretAccessKey && /\s/.test(secretAccessKey)) {
    errors.secretAccessKey = "The key shouldn't contain spaces";
  } else if (secretAccessKey && provider === "supabase") {
    const ref = endpoint ? endpoint.slice("https://".length).split(".")[0] : null;
    const problem = checkSupabaseKey(secretAccessKey, ref);
    if (problem) errors.secretAccessKey = problem;
  }

  return {
    value: { provider, name, endpoint, region, bucketName, accessKeyId, secretAccessKey },
    errors,
  };
}

/**
 * BYOS rule: DropTogether's own Supabase project (auth + metadata) must never be used as
 * an organizer's file storage. NEXT_PUBLIC_SUPABASE_URL is public and inlined into the
 * browser bundle too, so the form and the server apply the same rule.
 */
export const PLATFORM_PROJECT_MESSAGE =
  "That's DropTogether's own project. Connect a Supabase project that you own; your files must live in your account.";

export function isPlatformSupabaseHost(host, platformUrl = process.env.NEXT_PUBLIC_SUPABASE_URL) {
  const platformHost = parseEndpointHost(platformUrl);
  return Boolean(host && platformHost && host === platformHost);
}

/** Host part of an endpoint, for compact display. */
export function endpointHost(endpoint) {
  return parseEndpointHost(endpoint) || "";
}

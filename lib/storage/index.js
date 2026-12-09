import { CloudflareR2Provider } from "./cloudflare-r2";
import { AmazonS3Provider } from "./amazon-s3";
import { BackblazeB2Provider } from "./backblaze-b2";
import { SupabaseStorageProvider } from "./supabase";
import { isPlatformSupabaseHost, parseEndpointHost, PLATFORM_PROJECT_MESSAGE } from "./providers";

export { StorageProvider, contentDisposition, UPLOAD_URL_TTL_SECONDS, DOWNLOAD_URL_TTL_SECONDS, PROBE_PREFIX } from "./base";
export { describeStorageError } from "./errors";
export { CloudflareR2Provider, AmazonS3Provider, BackblazeB2Provider, SupabaseStorageProvider };

const IMPLEMENTATIONS = {
  supabase: SupabaseStorageProvider,
  cloudflare_r2: CloudflareR2Provider,
  amazon_s3: AmazonS3Provider,
  backblaze_b2: BackblazeB2Provider,
};

/**
 * Instantiate the provider for an already-authorized, decrypted connection config.
 * Server code only: the config contains the plaintext secret.
 *
 * @param {{ provider: string, endpoint: string, region?: string|null, bucketName: string,
 *           accessKeyId?: string|null, secretAccessKey: string, connectionId?: string }} config
 * @returns {import("./base").StorageProvider}
 */
export function createStorageProvider(config) {
  const Impl = IMPLEMENTATIONS[config?.provider];
  if (!Impl) throw new Error("Unsupported storage provider");
  // Defense in depth for BYOS: even a row written before this rule existed can never
  // turn DropTogether's own project into central file storage.
  if (config.provider === "supabase" && isPlatformSupabaseHost(parseEndpointHost(config.endpoint))) {
    throw new Error(PLATFORM_PROJECT_MESSAGE);
  }
  return new Impl(config);
}

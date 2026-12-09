import { S3CompatibleProvider } from "./s3-compatible";

/** Cloudflare R2 through its S3-compatible API (region "auto", path-style addressing). */
export class CloudflareR2Provider extends S3CompatibleProvider {
  static id = "cloudflare_r2";

  get signingRegion() {
    return "auto";
  }

  get forcePathStyle() {
    return true;
  }
}

import { S3CompatibleProvider } from "./s3-compatible";

/** Backblaze B2 through its S3-compatible API (region taken from the endpoint, e.g. us-west-004). */
export class BackblazeB2Provider extends S3CompatibleProvider {
  static id = "backblaze_b2";

  get signingRegion() {
    return this.region || this.endpoint.match(/^https:\/\/s3\.([a-z0-9-]+)\.backblazeb2\.com$/)?.[1] || "us-west-004";
  }

  get forcePathStyle() {
    return true;
  }
}

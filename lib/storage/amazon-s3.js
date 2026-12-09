import { S3CompatibleProvider } from "./s3-compatible";

/** Amazon S3 (signed for the bucket's region, virtual-hosted addressing). */
export class AmazonS3Provider extends S3CompatibleProvider {
  static id = "amazon_s3";

  constructor(config) {
    super(config);
    if (!config.region) throw new Error("Amazon S3 requires a region");
  }

  get signingRegion() {
    return this.region;
  }

  /**
   * AWS prefers virtual-hosted URLs. Bucket names containing dots don't match the
   * wildcard TLS certificate in that style, so those use path-style instead.
   */
  get forcePathStyle() {
    return this.bucketName.includes(".");
  }
}

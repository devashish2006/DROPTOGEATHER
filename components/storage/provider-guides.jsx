"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, ShieldCheck } from "lucide-react";
import { PROVIDERS } from "@/lib/storage/providers";
import { copyToClipboard } from "@/lib/utils/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/primitives";

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      type="button"
      onClick={async () => {
        if (await copyToClipboard(text)) {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }
      }}
    >
      {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
      {copied ? "Copied" : "Copy"}
    </Button>
  );
}

function CodeBlock({ code }) {
  return (
    <pre className="mt-3 overflow-x-auto rounded-xl bg-ink-950 p-4 font-mono text-[12.5px] leading-relaxed text-zinc-200">{code}</pre>
  );
}

const prose =
  "text-sm leading-relaxed text-ink-500 [&_b]:font-medium [&_b]:text-ink-900 [&_code]:rounded [&_code]:bg-zinc-100 [&_code]:px-1 [&_code]:font-mono [&_code]:text-[12px] [&_code]:text-ink-900";

function s3IamPolicy(bucket) {
  const b = bucket || "YOUR-BUCKET";
  return JSON.stringify(
    {
      Version: "2012-10-17",
      Statement: [
        { Effect: "Allow", Action: ["s3:ListBucket"], Resource: [`arn:aws:s3:::${b}`] },
        { Effect: "Allow", Action: ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"], Resource: [`arn:aws:s3:::${b}/*`] },
      ],
    },
    null,
    2
  );
}

function guideSteps(provider, bucketName) {
  switch (provider) {
    case "supabase":
      return [
        {
          title: "Use your own Supabase project",
          body: (
            <>
              Files are stored in <b>your</b> Supabase account and billed to you, never to DropTogether. Its secret key gives full
              access to that project, so we recommend a <b>separate project</b> used only for event files. DropTogether only ever
              touches the bucket you enter here.
            </>
          ),
        },
        {
          title: "Create a private bucket",
          body: (
            <>
              <b>Storage → New bucket</b>. Leave <b>Public bucket</b> off. If you set a file size limit, make it at least 100 MB. On the
              Free plan Supabase caps files at 50 MB, so large videos need a paid plan.
            </>
          ),
        },
        {
          title: "Copy the Project URL",
          body: (
            <>
              <b>Project Settings → Data API</b> shows the Project URL, e.g. <code>https://abcd….supabase.co</code>.
            </>
          ),
        },
        {
          title: "Copy a secret key",
          body: (
            <>
              <b>Project Settings → API Keys</b>: create or copy a <b>secret key</b> (<code>sb_secret_…</code>), or use the legacy{" "}
              <b>service_role</b> key. It&apos;s encrypted and never sent to browsers. Guests only get signed links for single files.
            </>
          ),
        },
      ];
    case "cloudflare_r2":
      return [
        {
          title: "Create a bucket",
          body: (
            <>
              <b>R2 Object Storage → Create bucket</b>. Pick a name (e.g. <code>my-event-photos</code>) and leave public access{" "}
              <b>disabled</b>. DropTogether only uses private, signed URLs.
            </>
          ),
        },
        {
          title: "Copy the S3 API endpoint",
          body: (
            <>
              Open the bucket → <b>Settings</b>. Copy the <b>S3 API</b> URL without the bucket name:{" "}
              <code>https://&lt;ACCOUNT_ID&gt;.r2.cloudflarestorage.com</code>. Pasting just the Account ID works too.
            </>
          ),
        },
        {
          title: "Create an R2 API token",
          body: (
            <>
              <b>R2 Object Storage → Manage API tokens → Create API token</b>. Permission <b>Object Read &amp; Write</b>, and under{" "}
              <b>Specify bucket(s)</b> select <b>only this bucket</b>.
            </>
          ),
        },
        {
          title: "Copy the S3 credentials",
          body: (
            <>
              Cloudflare shows the <b>Access Key ID</b> and <b>Secret Access Key</b> once. Paste both here, then add the CORS policy below.
            </>
          ),
        },
      ];
    case "amazon_s3":
      return [
        {
          title: "Create a bucket",
          body: (
            <>
              <b>S3 → Create bucket</b>. Note the <b>region</b>, and keep <b>Block all public access</b> turned on.
            </>
          ),
        },
        {
          title: "Create an IAM user with a scoped policy",
          body: (
            <>
              <b>IAM → Users → Create user</b> (no console access). Add an inline policy that allows only this bucket:
              <div className="mt-2 flex justify-end">
                <CopyButton text={s3IamPolicy(bucketName)} />
              </div>
              <CodeBlock code={s3IamPolicy(bucketName)} />
            </>
          ),
        },
        {
          title: "Create an access key",
          body: (
            <>
              Open the user → <b>Security credentials → Create access key</b> → <b>Application running outside AWS</b>. Copy the{" "}
              <b>Access key</b> and <b>Secret access key</b>.
            </>
          ),
        },
        {
          title: "Add the CORS policy",
          body: <>Bucket → <b>Permissions → Cross-origin resource sharing (CORS) → Edit</b>, then paste the policy below.</>,
        },
      ];
    case "backblaze_b2":
      return [
        {
          title: "Create a private bucket",
          body: (
            <>
              <b>B2 Cloud Storage → Buckets → Create a Bucket</b>. Set <b>Files in Bucket</b> to <b>Private</b>.
            </>
          ),
        },
        {
          title: "Copy the endpoint",
          body: (
            <>
              The bucket card shows its <b>Endpoint</b>, e.g. <code>s3.us-west-004.backblazeb2.com</code>. The region is the middle part.
            </>
          ),
        },
        {
          title: "Create an application key",
          body: (
            <>
              <b>Application Keys → Add a New Application Key</b>. Allow access to <b>only this bucket</b>, type <b>Read and Write</b>.
              Copy the <b>keyID</b> and <b>applicationKey</b> (shown once). The master key doesn&apos;t work with the S3 API.
            </>
          ),
        },
        {
          title: "Allow browser uploads (CORS)",
          body: <>Use the CORS rules below so guests&apos; browsers can upload straight to the bucket.</>,
        },
      ];
    default:
      return [];
  }
}

export function SetupGuide({ provider, bucketName }) {
  const info = PROVIDERS[provider];
  if (!info) return null;
  const steps = guideSteps(provider, bucketName);
  return (
    <Card className="h-fit p-6 lg:sticky lg:top-8">
      <h2 className="font-semibold text-ink-950">Setting up {info.label}</h2>
      <ol className="mt-5 flex flex-col gap-5">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3.5">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">
              {i + 1}
            </span>
            <div className={`min-w-0 flex-1 ${prose}`}>
              <div className="mb-0.5 font-medium text-ink-950">{s.title}</div>
              {s.body}
            </div>
          </li>
        ))}
      </ol>
      <a
        href={info.docsUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:text-brand-700"
      >
        {info.label} docs <ExternalLink className="size-3.5" aria-hidden="true" />
      </a>
    </Card>
  );
}

export function CorsCard({ provider, appUrl, bucketName }) {
  const info = PROVIDERS[provider];
  if (!info) return null;
  const origins = Array.from(new Set([appUrl, "http://localhost:3000"]));

  if (info.corsMode === "none") {
    return (
      <Card className="flex items-start gap-3 p-5">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden="true" />
        <div>
          <h2 className="font-semibold text-ink-950">No CORS setup needed</h2>
          <p className="mt-1 text-sm text-ink-500">
            Supabase Storage accepts browser uploads from any site that has a valid signed upload URL, and DropTogether issues those
            one file at a time.
          </p>
        </div>
      </Card>
    );
  }

  let intro;
  let code;
  if (info.corsMode === "b2") {
    const rules = JSON.stringify([
      {
        corsRuleName: "droptogether",
        allowedOrigins: origins,
        allowedOperations: ["s3_put", "s3_get", "s3_head"],
        allowedHeaders: ["content-type"],
        exposeHeaders: ["etag"],
        maxAgeSeconds: 3600,
      },
    ]);
    code = `b2 bucket update --cors-rules '${rules}' ${bucketName || "YOUR-BUCKET"} allPrivate`;
    intro = (
      <>
        Quickest: bucket → <b>CORS Rules</b> → <b>Share everything in this bucket with this one origin</b>, enter <code>{appUrl}</code>{" "}
        and apply to the <b>S3 Compatible API</b>. To allow several origins, run this with the{" "}
        <a className="font-medium text-brand-600 hover:text-brand-700" href="https://www.backblaze.com/docs/cloud-storage-command-line-tools" target="_blank" rel="noopener noreferrer">
          B2 CLI
        </a>
        :
      </>
    );
  } else {
    code = JSON.stringify(
      [
        {
          AllowedOrigins: origins,
          AllowedMethods: ["PUT", "GET", "HEAD"],
          AllowedHeaders: ["Content-Type"],
          ExposeHeaders: ["ETag"],
          MaxAgeSeconds: 3600,
        },
      ],
      null,
      2
    );
    intro =
      provider === "cloudflare_r2" ? (
        <>
          In Cloudflare, open your bucket → <b>Settings → CORS Policy → Add CORS policy</b> and paste:
        </>
      ) : (
        <>
          In the S3 console, open your bucket → <b>Permissions → Cross-origin resource sharing (CORS) → Edit</b> and paste:
        </>
      );
  }

  return (
    <Card className="p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-semibold text-ink-950">CORS policy (required)</h2>
          <p className={`mt-1 ${prose}`}>
            Guests&apos; browsers upload directly to your bucket, so it must allow requests from this app. {intro}
          </p>
        </div>
        <CopyButton text={code} />
      </div>
      <CodeBlock code={code} />
      <p className="mt-3 text-[13px] text-ink-500">
        After saving, use <b className="font-medium text-ink-900">Check browser uploads</b> on the connection to confirm it works.
      </p>
    </Card>
  );
}

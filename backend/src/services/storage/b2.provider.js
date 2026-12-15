/**
 * File storage in Backblaze B2 (Phase 5; B2 replaced Cloudflare R2 in 4.66, because R2 asks for a
 * payment card and B2's free 10 GB do not).
 *
 * B2 speaks the Amazon S3 API, so the official AWS SDK works with it:
 *   @aws-sdk/client-s3            the S3 commands (head, get, delete, copy)
 *   @aws-sdk/s3-request-presigner signed URLs: a link that allows ONE action on ONE
 *                                 object for a few minutes, without any key in the browser
 *
 * The bucket is private. The secret key stays on this server: the browser only
 * ever gets a signed URL for one file.
 */

const { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand, CopyObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { contentDisposition } = require('./disposition');

/** The region of a B2 endpoint: https://s3.us-east-005.backblazeb2.com → "us-east-005". */
function regionOf(endpoint) {
  const match = /^https:\/\/s3\.([a-z0-9-]+)\.backblazeb2\.com/.exec(endpoint);
  if (!match) throw new Error('B2_ENDPOINT must look like https://s3.<region>.backblazeb2.com');
  return match[1];
}

/**
 * endpoint: the bucket's S3 endpoint (B2 shows it on the bucket card).
 * keyId, applicationKey: a B2 application key with read and write access (the "keyID" and the "applicationKey").
 */
function createB2Storage({ endpoint, keyId, applicationKey, bucket }) {
  const client = new S3Client({
    region: regionOf(endpoint),
    endpoint: endpoint.replace(/\/$/, ''),
    credentials: { accessKeyId: keyId, secretAccessKey: applicationKey },
    // The bucket in the path (…backblazeb2.com/<bucket>/<key>), not in the host name: works for every bucket name.
    forcePathStyle: true,
    // Newer AWS SDKs add extra checksum headers to every upload. Send them only when S3 requires them,
    // so the signed upload link stays a plain PUT that B2 accepts.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });

  return {
    name: 'b2',

    /**
     * A URL the browser PUTs the file to. The content type and the exact size are part
     * of the signature, so B2 refuses a different type or size (403).
     */
    async presignUpload({ key, mimeType, size, expiresIn }) {
      const command = new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: mimeType, ContentLength: size });
      return getSignedUrl(client, command, { expiresIn, signableHeaders: new Set(['content-type', 'content-length']) });
    },

    /** A URL that opens (inline) or saves (attachment) the file. */
    async presignDownload({ key, fileName, mimeType, download, expiresIn }) {
      const command = new GetObjectCommand({
        Bucket: bucket,
        Key: key,
        ResponseContentType: mimeType,
        ResponseContentDisposition: contentDisposition(fileName, download),
      });
      return getSignedUrl(client, command, { expiresIn });
    },

    /** { size, contentType } of a stored object, or null when it is not there. */
    async head(key) {
      try {
        const result = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return { size: result.ContentLength ?? 0, contentType: result.ContentType ?? null };
      } catch (error) {
        if (error.name === 'NotFound' || error.$metadata?.httpStatusCode === 404) return null;
        throw error;
      }
    },

    /** The first `length` bytes of an object (to check its real type). */
    async readStart(key, length) {
      const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key, Range: `bytes=0-${length - 1}` }));
      return Buffer.from(await result.Body.transformToByteArray());
    },

    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },

    /** Copies an object inside the bucket (a duplicated course gets its own files). */
    async copy(fromKey, toKey) {
      await client.send(new CopyObjectCommand({ Bucket: bucket, Key: toKey, CopySource: `${bucket}/${encodeURIComponent(fromKey)}` }));
    },
  };
}

module.exports = { createB2Storage, regionOf };

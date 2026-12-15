/**
 * Puts the CORS rule on the Backblaze B2 bucket, so the browser may upload files straight to it.
 *
 * Why: the app's pages (for example http://localhost:5173 or https://<project>.pages.dev) send
 * the file bytes to B2 with a signed link. A browser does that only when the bucket says the
 * page's address is allowed (a CORS rule). B2's website cannot write this rule for the S3 API,
 * so this script sends it with the same keys the server uses.
 *
 *   npm run storage-cors                                  (allows APP_ORIGIN from .env)
 *   npm run storage-cors -- https://skillforge.pages.dev  (allows APP_ORIGIN and the addresses given)
 *
 * It prints the rule B2 saved. It never prints a key.
 */

const { S3Client, PutBucketCorsCommand, GetBucketCorsCommand } = require('@aws-sdk/client-s3');
const { env } = require('../src/config/env');
const { regionOf } = require('../src/services/storage/b2.provider');

/** Sends the rule and reads it back. origins: the page addresses that may upload and open files. */
async function setupStorageCors(origins) {
  if (env.storageProvider !== 'b2') {
    throw new Error('Set B2_ENDPOINT, B2_KEY_ID, B2_APPLICATION_KEY and B2_BUCKET in backend/.env first (section 6 of .env.example).');
  }
  const client = new S3Client({
    region: regionOf(env.B2_ENDPOINT),
    endpoint: env.B2_ENDPOINT.replace(/\/$/, ''),
    credentials: { accessKeyId: env.B2_KEY_ID, secretAccessKey: env.B2_APPLICATION_KEY },
    forcePathStyle: true,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
  const rule = {
    // Only these page addresses, never "*".
    AllowedOrigins: origins,
    // PUT: the upload. GET and HEAD: open, play and download.
    AllowedMethods: ['PUT', 'GET', 'HEAD'],
    // The upload sends its file type; the signed link includes it.
    AllowedHeaders: ['content-type'],
    // The browser may remember the answer for one hour.
    MaxAgeSeconds: 3600,
  };
  await client.send(new PutBucketCorsCommand({ Bucket: env.B2_BUCKET, CORSConfiguration: { CORSRules: [rule] } }));
  const saved = await client.send(new GetBucketCorsCommand({ Bucket: env.B2_BUCKET }));
  return saved.CORSRules ?? [];
}

// Run from the command line (not when a test imports this file).
if (require.main === module) {
  // APP_ORIGIN first, then the addresses on the command line, each once, without a trailing slash.
  const origins = [...new Set([env.APP_ORIGIN, ...process.argv.slice(2)].map((origin) => origin.replace(/\/$/, '')))];
  setupStorageCors(origins)
    .then((rules) => {
      console.log(`CORS rule saved on bucket "${env.B2_BUCKET}":`);
      console.log(JSON.stringify(rules, null, 2));
    })
    .catch((error) => {
      console.error(`Could not save the CORS rule: ${error.name}: ${error.message}`);
      // A key limited to one bucket may lack the right to change bucket settings.
      if (error.name === 'AccessDenied' || error.$metadata?.httpStatusCode === 403) {
        console.error('Hint: make the B2 application key with "Read and Write" access, then run this again.');
      }
      process.exitCode = 1;
    });
}

module.exports = { setupStorageCors };

/**
 * Phase 5: the first-bytes type check (utils/fileType.js) and the B2 provider's
 * signed URLs. Signing happens on this computer, so no B2 account is needed.
 */

const { detectType, contentMatches, extensionOf } = require('../src/utils/fileType');
const { createB2Storage, regionOf } = require('../src/services/storage/b2.provider');
const { contentDisposition } = require('../src/services/storage/disposition');
const { BYTES } = require('./helpers/files');

describe('detectType and contentMatches', () => {
  test('known files are recognised by their first bytes', () => {
    expect(detectType(BYTES.pdf)).toBe('pdf');
    expect(detectType(BYTES.png)).toBe('png');
    expect(detectType(BYTES.mp4)).toBe('mp4');
    expect(detectType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(detectType(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]))).toBe('webp');
    expect(detectType(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))).toBe('webm');
    expect(detectType(Buffer.from([0x50, 0x4b, 0x03, 0x04]))).toBe('zip');
    expect(detectType(BYTES.exe)).toBeNull();
    expect(detectType(Buffer.alloc(0))).toBeNull();
  });

  test('the ending decides what the bytes must be; endings without a rule take anything', () => {
    expect(contentMatches('.pdf', BYTES.pdf)).toBe(true);
    expect(contentMatches('.pdf', BYTES.exe)).toBe(false);
    expect(contentMatches('.jpg', BYTES.png)).toBe(false); // a PNG renamed to .jpg
    expect(contentMatches('.mov', BYTES.mp4)).toBe(true);
    expect(contentMatches('.pptx', Buffer.from([0x50, 0x4b, 0x03, 0x04]))).toBe(true);
    expect(contentMatches('.xlsx', BYTES.exe)).toBe(true); // the "file" kind (the mock has no rule)
    expect(extensionOf('Report.Final.PDF')).toBe('.pdf');
    expect(extensionOf('README')).toBe('');
  });
});

describe('B2 signed URLs', () => {
  const b2 = createB2Storage({ endpoint: 'https://s3.us-east-005.backblazeb2.com', keyId: 'test-key-id', applicationKey: 'test-application-key', bucket: 'skillforge-files' });

  test('the region comes from the endpoint', () => {
    expect(regionOf('https://s3.us-east-005.backblazeb2.com')).toBe('us-east-005');
    expect(regionOf('https://s3.eu-central-003.backblazeb2.com/')).toBe('eu-central-003');
    expect(() => regionOf('https://example.com')).toThrow(/B2_ENDPOINT/);
  });

  test('the upload URL signs the content type and the exact size, and expires', async () => {
    const url = new URL(await b2.presignUpload({ key: 'files/abc.pdf', mimeType: 'application/pdf', size: 1234, expiresIn: 600 }));
    expect(url.host).toBe('s3.us-east-005.backblazeb2.com');
    expect(url.searchParams.get('X-Amz-Credential')).toContain('/us-east-005/s3/aws4_request');
    // No extra checksum fields: the signed link stays a plain PUT.
    expect(url.searchParams.has('x-amz-checksum-crc32')).toBe(false);
    expect(url.searchParams.has('x-amz-sdk-checksum-algorithm')).toBe(false);
    expect(url.pathname).toBe('/skillforge-files/files/abc.pdf');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe('content-length;content-type;host');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('600');
    expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[a-f0-9]{64}$/);
    // The secret key itself is never in a URL.
    expect(url.toString()).not.toContain('test-application-key');
  });

  test('the download URL names the file and says open or save', async () => {
    const url = new URL(await b2.presignDownload({ key: 'files/abc.pdf', fileName: 'Notes.pdf', mimeType: 'application/pdf', download: true, expiresIn: 300 }));
    expect(url.searchParams.get('response-content-disposition')).toBe(contentDisposition('Notes.pdf', true));
    expect(url.searchParams.get('response-content-type')).toBe('application/pdf');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(contentDisposition('Ünïcode "name".pdf', false)).toBe(`inline; filename="_n_code _name_.pdf"; filename*=UTF-8''%C3%9Cn%C3%AFcode%20%22name%22.pdf`);
  });
});

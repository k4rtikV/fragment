import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import { test } from 'node:test';
import { createImageService } from '../src/services/imageService.js';

const credentials = {
  cloudName: 'test-cloud',
  apiKey: 'test-key',
  apiSecret: 'test-secret',
};

// Model the documented Cloudinary rule: with allowed_formats plus format,
// listed formats bypass conversion. Capture the real adapter's upload options.
function fakeProvider(sourceFormat, { fail = false, invalidResponse = false } = {}) {
  const calls = { options: [], removed: [] };
  return {
    calls,
    config() {},
    uploader: {
      upload_stream(options, callback) {
        calls.options.push(options);
        return new Writable({
          write(_chunk, _encoding, done) {
            done();
          },
          final(done) {
            if (fail) {
              callback({ http_code: 401, message: 'Do not log test-secret' });
            } else {
              const format = options.allowed_formats?.includes(sourceFormat)
                ? sourceFormat
                : (options.format ?? sourceFormat);
              callback(null, {
                public_id: options.public_id,
                format: invalidResponse ? 'jpg' : format,
                secure_url: `https://res.cloudinary.com/test-cloud/image/upload/${options.public_id}.${format}`,
                width: 100,
                height: 100,
              });
            }
            done();
          },
        });
      },
      async destroy(publicId) {
        calls.removed.push(publicId);
        return { result: 'ok' };
      },
    },
  };
}

for (const sourceFormat of ['jpg', 'png', 'webp']) {
  test(`Cloudinary upload converts ${sourceFormat} to WebP without preserving allowed source formats`, async () => {
    const provider = fakeProvider(sourceFormat);
    const media = createImageService(credentials, provider);
    // Signature validation is covered separately by the HTTP post tests.
    const image = await media.uploadImage({ buffer: Buffer.from('test payload') });
    assert.equal(image.format, 'webp');
    assert.match(image.url, /\.webp$/);
    assert.equal(provider.calls.options[0].format, 'webp');
    assert.equal(provider.calls.options[0].allowed_formats, undefined);
    assert.equal(provider.calls.removed.length, 0);
    assert.equal(await media.removeImage(image.publicId), true);
    assert.deepEqual(provider.calls.removed, [image.publicId]);
  });
}

test('unexpected media responses are rejected and the uploaded asset is cleaned up', async () => {
  const provider = fakeProvider('png', { invalidResponse: true });
  const media = createImageService(credentials, provider);
  await assert.rejects(() => media.uploadImage({ buffer: Buffer.from('test payload') }), {
    code: 'IMAGE_UPLOAD_FAILED',
  });
  assert.deepEqual(provider.calls.removed, [provider.calls.options[0].public_id]);
});

test('provider error responses are sanitized and trigger cleanup', async (t) => {
  const provider = fakeProvider('png', { fail: true });
  const warn = t.mock.method(console, 'warn', () => {});
  const media = createImageService(credentials, provider);
  await assert.rejects(() => media.uploadImage({ buffer: Buffer.from('test payload') }), {
    code: 'IMAGE_UPLOAD_FAILED',
  });
  assert.deepEqual(provider.calls.removed, [provider.calls.options[0].public_id]);
  const log = warn.mock.calls.flatMap((call) => call.arguments).join(' ');
  assert.match(log, /provider upload HTTP status: 401/);
  assert.doesNotMatch(log, /test-secret/);
});

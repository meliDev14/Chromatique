import { createHandler } from '../lib/studio-handler.mjs';
import { createBlobStore } from '../lib/cloud-store.mjs';

export default {
  async fetch(request) {
    const secret=process.env.CHROMATIQUE_SESSION_SECRET||'';
    if(!process.env.BLOB_READ_WRITE_TOKEN || secret.length<32) return createHandler()(request);
    const blob=await import('@vercel/blob');
    return createHandler({store:createBlobStore(blob),secret})(request);
  }
};

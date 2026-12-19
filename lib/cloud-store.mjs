// All records are private Vercel Blobs. Saved items use separate objects so
// concurrent requests cannot overwrite somebody else's collection or an entire database.
export function createBlobStore(blob) {
  const prefix = 'chromatique-v1/';
  const accountPath = id => `${prefix}accounts/${id}.json`;
  const historyPrefix = id => `${prefix}history/${id}/`;
  const read = async path => {
    const result = await blob.get(path, { access: 'private', useCache: false });
    if (!result) return null;
    if (result.statusCode !== 200 || !result.stream) throw Error('Storage read failed');
    return new Response(result.stream).json();
  };
  const write = (path, value) => blob.put(path, JSON.stringify(value), {
    access: 'private', addRandomSuffix: false, allowOverwrite: false,
    contentType: 'application/json', cacheControlMaxAge: 60
  });
  return {
    findAccount: id => read(accountPath(id)),
    async createAccount(id, account) {
      if (await read(accountPath(id))) return false;
      try { await write(accountPath(id), account); return true; }
      catch (error) { if (await read(accountPath(id))) return false; throw error; }
    },
    async history(id) {
      const files = await blob.list({ prefix: historyPrefix(id), limit: 100 });
      const items = await Promise.all(files.blobs.map(b => read(b.pathname)));
      return items.filter(Boolean).sort((a,b) => b.created.localeCompare(a.created));
    },
    async add(id, item) { await write(`${historyPrefix(id)}${item.id}.json`, item); return item; },
    async remove(id, itemId) { await blob.del(`${historyPrefix(id)}${itemId}.json`); }
  };
}
